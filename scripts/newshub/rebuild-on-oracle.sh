#!/usr/bin/env bash
set -euo pipefail
umask 077

usage() {
    cat <<'EOF'
Usage: rebuild-on-oracle.sh <commit> [--switch] [--repo /path/to/RSSHub]
                            [--rsshub-dir ~/rsshub] [--service rsshub]

Build and compare a candidate with the running Compose service. Only --switch
changes the production image. Requires Bash, Docker Compose v2, curl, Python 3,
GNU timeout and flock. The commit must be a 7-40 character hexadecimal Git hash.
EOF
}

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

commit=''
switchRequested=0
sourceRepo=''
rsshubDir="${HOME}/rsshub"
service='rsshub'
while (($#)); do
    case "$1" in
        --switch) switchRequested=1; shift ;;
        --repo|--rsshub-dir|--service)
            (($# >= 2)) || die "Missing value for $1"
            case "$1" in
                --repo) sourceRepo=$2 ;;
                --rsshub-dir) rsshubDir=$2 ;;
                --service) service=$2 ;;
            esac
            shift 2 ;;
        -h|--help) usage; exit 0 ;;
        -*) die "Unknown option: $1" ;;
        *) [[ -z "$commit" ]] || die 'Provide exactly one commit'; commit=$1; shift ;;
    esac
done
[[ "$commit" =~ ^[a-fA-F0-9]{7,40}$ ]] || { usage >&2; die 'A hexadecimal commit is required'; }
for tool in docker curl python3 timeout flock tar; do
    command -v "$tool" >/dev/null || die "Required command is missing: $tool"
done
[[ -z "$sourceRepo" ]] || command -v git >/dev/null || die 'git is required with --repo'
rsshubDir=$(cd "$rsshubDir" && pwd)
composeFile="$rsshubDir/docker-compose.yml"
routesFile="$rsshubDir/warm-routes.txt"
[[ -f "$composeFile" && -f "$routesFile" ]] || die "Expected $composeFile and $routesFile"
exec 9>"$rsshubDir/.rebuild-on-oracle.lock"
flock -n 9 || die 'Another rebuild is running'
compose=(docker compose --project-directory "$rsshubDir" -f "$composeFile")
workDir=$(mktemp -d "${TMPDIR:-/tmp}/rsshub-newshub-build.XXXXXXXX")
sidecarId=''
backupPath=''
switchStarted=0
switchVerified=0

cleanup() {
    local status=$?
    trap - EXIT INT TERM
    set +e
    if ((switchStarted && !switchVerified)); then
        printf 'Restoring previous Compose file: %s\n' "$backupPath" >&2
        if cp -p -- "$backupPath" "$composeFile" && timeout 90s "${compose[@]}" up -d --no-deps "$service"; then
            printf 'Previous image restored; Compose startup completed.\n' >&2
        else
            printf 'ERROR: automatic rollback failed; restore %s and run docker compose up -d manually.\n' "$backupPath" >&2
        fi
        status=1
    fi
    if [[ -n "$sidecarId" ]]; then
        timeout 30s docker rm -f "$sidecarId" >/dev/null || status=1
    fi
    rm -rf -- "$workDir"
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Private snapshots contain runtime environment values; never write them to logs.
"${compose[@]}" config --format json >"$workDir/compose.json"
"${compose[@]}" ps --status running -q "$service" >"$workDir/container-id"
containerId=$(python3 - "$workDir/container-id" <<'PY'
import pathlib, sys
ids = pathlib.Path(sys.argv[1]).read_text().split()
if len(ids) != 1:
    raise SystemExit('Expected exactly one running container for the selected service')
print(ids[0])
PY
)
docker inspect "$containerId" >"$workDir/runtime.json"
python3 - "$workDir" "$service" "$routesFile" "$composeFile" <<'PY'
import hashlib, json, pathlib, re, sys, urllib.parse
work = pathlib.Path(sys.argv[1])
service = sys.argv[2]
config = json.loads((work / 'compose.json').read_text())
if service not in config.get('services', {}):
    raise SystemExit(f'Compose service does not exist: {service}')
runtime = json.loads((work / 'runtime.json').read_text())[0]
if config['services'][service].get('image') != runtime['Config']['Image']:
    raise SystemExit('Compose image differs from the running container; reconcile it before rebuilding')
if runtime.get('Mounts') or config['services'][service].get('command') or config['services'][service].get('entrypoint'):
    raise SystemExit('Production mounts or custom startup commands need an explicit sidecar strategy; refusing an unequal comparison')
host = runtime['HostConfig']
if host.get('NetworkMode') in ('host', 'none') or str(host.get('NetworkMode', '')).startswith('container:'):
    raise SystemExit('An isolated sidecar requires normal Docker networking, not host/none/container mode')
env = runtime['Config'].get('Env') or []
if any('\n' in value or '\r' in value for value in env):
    raise SystemExit('Multiline environment values cannot be cloned through an env file')
(work / 'runtime.env').write_text('\n'.join(env) + '\n')
env_map = dict(value.split('=', 1) for value in env if '=' in value)
if env_map.get('CACHE_TYPE', 'memory') not in ('memory', ''):
    raise SystemExit('Shared external caches can hide candidate regressions; this script requires memory/disabled cache')
port = env_map.get('PORT', '1200')
if not re.fullmatch(r'\d+', port) or not 0 < int(port) < 65536:
    raise SystemExit('Invalid runtime PORT')
bindings = (runtime['NetworkSettings'].get('Ports') or {}).get(f'{port}/tcp') or []
bindings = [entry for entry in bindings if entry.get('HostIp') in ('', '0.0.0.0', '127.0.0.1')]
if not bindings:
    raise SystemExit('The live service needs an IPv4 localhost-accessible published port')
(work / 'live-url').write_text(f"http://127.0.0.1:{bindings[0]['HostPort']}")
networks = list(runtime['NetworkSettings'].get('Networks') or {})
if not networks:
    raise SystemExit('Running service has no Docker network')
(work / 'networks').write_text('\n'.join(networks) + '\n')
args = ['--env-file', str(work / 'runtime.env'), '--publish', f'127.0.0.1::{port}', '--network', networks[0]]
for key, flag in [('Memory', '--memory'), ('MemorySwap', '--memory-swap'), ('MemoryReservation', '--memory-reservation'), ('NanoCpus', '--cpus'), ('CpuShares', '--cpu-shares'), ('CpuPeriod', '--cpu-period'), ('CpuQuota', '--cpu-quota'), ('PidsLimit', '--pids-limit')]:
    value = host.get(key)
    if value and value != -1:
        args += [flag, str(value / 1_000_000_000) if key == 'NanoCpus' else str(value)]
if host.get('MemorySwap') == -1:
    args += ['--memory-swap', '-1']
for value in host.get('Dns') or []:
    args += ['--dns', value]
for value in host.get('ExtraHosts') or []:
    args += ['--add-host', value]
(work / 'create-args').write_bytes(b'\0'.join(value.encode() for value in args) + b'\0')
(work / 'port').write_text(port)
(work / 'original-image').write_text(runtime['Config']['Image'])
(work / 'compose-sha').write_text(hashlib.sha256(pathlib.Path(sys.argv[4]).read_bytes()).hexdigest())
routes = []
for line in pathlib.Path(sys.argv[3]).read_text().splitlines():
    value = line.strip()
    if not value or value.startswith('#'):
        continue
    parsed = urllib.parse.urlsplit(value)
    if parsed.scheme or parsed.netloc:
        if parsed.scheme != 'http' or parsed.hostname not in ('localhost', '127.0.0.1') or parsed.username or parsed.password:
            raise SystemExit('Warm routes must be paths or HTTP loopback URLs')
        value = parsed.path + ('?' + parsed.query if parsed.query else '')
    if not value.startswith('/') or value.startswith('//') or '#' in value or any(ord(c) <= 32 for c in value):
        raise SystemExit(f'Invalid warm route: {value!r}')
    if value not in routes:
        routes.append(value)
if not routes:
    raise SystemExit('Warm routes file has no routes')
(work / 'routes').write_text('\n'.join(routes) + '\n')
print(f"Runtime snapshot: MEMORY_MAX={env_map.get('MEMORY_MAX', '(image default)')}; memory limit={host.get('Memory', 0)} bytes; {len(routes)} warm routes")
PY

mkdir "$workDir/source"
if [[ -n "$sourceRepo" ]]; then
    fullCommit=$(git -C "$sourceRepo" rev-parse --verify "${commit}^{commit}")
    git -C "$sourceRepo" archive "$fullCommit" | tar -x -C "$workDir/source"
else
    curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 60 \
        "https://api.github.com/repos/Harviewang/RSSHub/commits/$commit" -o "$workDir/commit.json"
    fullCommit=$(python3 - "$workDir/commit.json" "$commit" <<'PY'
import json, re, sys
sha = json.load(open(sys.argv[1]))['sha']
if not re.fullmatch('[a-f0-9]{40}', sha) or not sha.startswith(sys.argv[2].lower()):
    raise SystemExit('GitHub returned a different commit')
print(sha)
PY
)
    curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 180 \
        "https://api.github.com/repos/Harviewang/RSSHub/tarball/$fullCommit" -o "$workDir/source.tar.gz"
    tar -xzf "$workDir/source.tar.gz" --strip-components=1 -C "$workDir/source"
fi
shortCommit=${fullCommit:0:8}
image="rsshub-newshub:$(date +%Y%m%d)-$shortCommit"
[[ -f "$workDir/source/Dockerfile" ]] || die 'The selected commit has no Dockerfile'
[[ "$image" != "$(cat "$workDir/original-image")" ]] || die 'This dated commit tag is already running; refusing to overwrite its rollback image'
printf 'Building %s from %s (40 minute build timeout)\n' "$image" "$fullCommit"
timeout --signal=TERM --kill-after=60s 2400s docker build -t "$image" "$workDir/source"
createArgs=()
while IFS= read -r -d '' argument; do
    createArgs+=("$argument")
done <"$workDir/create-args"
sidecarName="rsshub-newshub-check-${shortCommit}-$$"
sidecarId=$(docker create --name "$sidecarName" --label newshub.rebuild=true "${createArgs[@]}" "$image")
networks=()
while IFS= read -r network; do
    networks+=("$network")
done <"$workDir/networks"
for network in "${networks[@]:1}"; do
    docker network connect "$network" "$sidecarId"
done
docker start "$sidecarId" >/dev/null
port=$(cat "$workDir/port")
docker inspect "$sidecarId" >"$workDir/sidecar.json"
candidateUrl=$(python3 - "$workDir/sidecar.json" "$port" <<'PY'
import json, sys
binding = json.load(open(sys.argv[1]))[0]['NetworkSettings']['Ports'][sys.argv[2] + '/tcp'][0]
print('http://127.0.0.1:' + binding['HostPort'])
PY
)
liveUrl=$(cat "$workDir/live-url")

waitReady() {
    local baseUrl=$1 deadline=$((SECONDS + 90))
    while ((SECONDS < deadline)); do
        if curl --fail --silent --connect-timeout 2 --max-time 3 "$baseUrl/" -o /dev/null; then
            return 0
        fi
        sleep 1
    done
    return 1
}

checkRoutes() {
    local baseUrl=$1 resultFile=$2 route metrics rc status count seconds failed=0 index=0
    : >"$resultFile"
    while IFS= read -r route; do
        index=$((index + 1))
        rc=0
        : >"$workDir/body"
        metrics=$(curl --silent --show-error --connect-timeout 10 --max-time 90 --output "$workDir/body" \
            --write-out '%{http_code}\t%{time_total}' "$baseUrl$route") || rc=$?
        IFS=$'\t' read -r status seconds <<<"$metrics"
        count=$(python3 - "$workDir/body" <<'PY'
import json, pathlib, sys, xml.etree.ElementTree as ET
try:
    body = pathlib.Path(sys.argv[1]).read_bytes()
    try:
        data = json.loads(body)
        items = data.get('items', data.get('item', [])) if isinstance(data, dict) else []
        count = len(items) if isinstance(items, list) else 0
    except (ValueError, UnicodeError):
        root = ET.fromstring(body)
        local = lambda tag: tag.rsplit('}', 1)[-1]
        count = sum(local(node.tag) in ('item', 'entry') for node in root.iter()) if local(root.tag) in ('rss', 'RDF', 'feed') else 0
    print(count)
except (OSError, ET.ParseError, ValueError):
    print(0)
PY
)
        printf '%s\t%s\t%s\t%s\n' "$route" "${status:-000}" "$count" "${seconds:-0}" >>"$resultFile"
        if ((rc != 0 || count < 1)) || [[ "$status" != 200 ]]; then
            failed=1
        fi
        printf '[%s] %s HTTP=%s items=%s seconds=%s\n' "$index" "$route" "${status:-000}" "$count" "${seconds:-0}"
    done <"$workDir/routes"
    return "$failed"
}

printComparison() {
    python3 - "$1" "$2" <<'PY'
import pathlib, sys
def read(path):
    return [line.split('\t') for line in pathlib.Path(path).read_text().splitlines()]
print('\n| Route | Current HTTP/items/seconds | Candidate HTTP/items/seconds |')
print('|---|---|---|')
for old, new in zip(read(sys.argv[1]), read(sys.argv[2])):
    print(f"| {old[0]} | {' / '.join(old[1:])} | {' / '.join(new[1:])} |")
PY
}

waitReady "$candidateUrl" || die 'Candidate did not become ready within 90 seconds'
printf 'Checking current image: %s\n' "$(cat "$workDir/original-image")"
checkRoutes "$liveUrl" "$workDir/current.tsv" || printf 'Current image has failing routes; candidate still must pass every route.\n' >&2
candidatePassed=1
checkRoutes "$candidateUrl" "$workDir/candidate.tsv" || candidatePassed=0
printComparison "$workDir/current.tsv" "$workDir/candidate.tsv"
((candidatePassed)) || die 'Candidate warm check failed; production was not changed'
if ((!switchRequested)); then
    printf '\nCandidate passed. Production image unchanged. Rerun with --switch to rebuild, validate and switch.\n'
    exit 0
fi

backupPath="$composeFile.bak-$(date +%Y%m%d-%H%M%S)-$$"
python3 - "$composeFile" "$workDir/compose-sha" <<'PY'
import hashlib, pathlib, sys
if hashlib.sha256(pathlib.Path(sys.argv[1]).read_bytes()).hexdigest() != pathlib.Path(sys.argv[2]).read_text():
    raise SystemExit('Compose file changed during build; refusing to overwrite it. Rerun the script.')
PY
cp -p -- "$composeFile" "$backupPath"
switchStarted=1
python3 - "$composeFile" "$service" "$image" <<'PY'
import os, pathlib, re, shutil, sys, tempfile
path = pathlib.Path(sys.argv[1])
lines = path.read_text().splitlines(keepends=True)
service = re.escape(sys.argv[2])
services = next((i for i, line in enumerate(lines) if re.match(r'^services:\s*(?:#.*)?$', line.rstrip())), None)
if services is None:
    raise SystemExit('Compose needs a normal top-level services mapping')
start = next((i for i in range(services + 1, len(lines)) if re.match(r'^( +)[\x22\x27]?' + service + r'[\x22\x27]?:\s*(?:#.*)?$', lines[i].rstrip())), None)
if start is None:
    raise SystemExit('Cannot locate selected service in Compose YAML; no image changed')
indent = len(lines[start]) - len(lines[start].lstrip())
end = next((i for i in range(start + 1, len(lines)) if lines[i].strip() and not lines[i].lstrip().startswith('#') and len(lines[i]) - len(lines[i].lstrip()) <= indent), len(lines))
children = [len(line) - len(line.lstrip()) for line in lines[start + 1:end] if line.strip() and not line.lstrip().startswith('#')]
child_indent = min(children, default=indent + 2)
images = [i for i in range(start + 1, end) if re.match(r'^ {' + str(child_indent) + r'}image:\s*\S', lines[i])]
if len(images) != 1:
    raise SystemExit('Expected one explicit image scalar in selected service; anchors/merged images are unsupported')
index = images[0]
lines[index] = ' ' * child_indent + 'image: ' + sys.argv[3] + '\n'
fd, temp = tempfile.mkstemp(prefix=path.name + '.new-', dir=path.parent)
try:
    with os.fdopen(fd, 'w') as output:
        output.write(''.join(lines))
    shutil.copystat(path, temp)
    os.replace(temp, path)
finally:
    if os.path.exists(temp):
        os.unlink(temp)
PY
"${compose[@]}" config --format json >"$workDir/switched-compose.json"
python3 - "$workDir/switched-compose.json" "$service" "$image" <<'PY'
import json, sys
if json.load(open(sys.argv[1]))['services'][sys.argv[2]].get('image') != sys.argv[3]:
    raise SystemExit('Modified Compose did not resolve to the candidate image')
PY
timeout 90s "${compose[@]}" up -d --no-deps "$service"
waitReady "$liveUrl" || die 'Switched service did not become ready; automatic rollback follows'
checkRoutes "$liveUrl" "$workDir/switched.tsv" || die 'Post-switch warm check failed; automatic rollback follows'
switchVerified=1
printf '\nSwitched to %s; every route passed. Backup: %s\n' "$image" "$backupPath"
printf 'Previous and candidate images are retained for rollback.\n'
