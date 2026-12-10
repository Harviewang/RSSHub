# NewsHub 的 RSSHub 镜像更新

在甲骨文东京主机执行 `rebuild-on-oracle.sh`。默认只构建、比较并验证候选镜像；加 `--switch` 才替换生产服务。脚本不修改预热清单、不推送源码、不删除镜像。

## 更新流程

每月或上游有需要的路由修复时，在本地分叉仓库先同步上游、完成检查，再推送到 `Harviewang/RSSHub`：

```bash
git fetch upstream
git rebase upstream/master
pnpm exec tsc --noEmit
git push origin HEAD
git rev-parse HEAD
```

上面 `origin` 应指向 `Harviewang/RSSHub`；已发布分支若因 rebase 需要非快进更新，按该分支现行协作约定处理。将所选提交内的本脚本放到甲骨文 `~/rsshub/rebuild-on-oracle.sh`，再执行：

```bash
bash ~/rsshub/rebuild-on-oracle.sh <提交号> | tee ~/rsshub/rebuild-check.log
# 查看对比表后，要切换时执行；本次会重新构建并重新验收。
bash ~/rsshub/rebuild-on-oracle.sh <提交号> --switch | tee ~/rsshub/rebuild-switch.log
```

提交号接受 7–40 位十六进制 SHA。默认通过 GitHub 公共 API 将短 SHA 解析为完整 SHA，再下载该提交的 tarball；不依赖远端分支当时指向哪里。也可从甲骨文已有的本地 Git 仓库取源码：

```bash
bash ~/rsshub/rebuild-on-oracle.sh <提交号> --repo /path/to/RSSHub --switch
```

目录或服务名不同可传 `--rsshub-dir /path/to/rsshub --service rsshub`。默认配置文件是 `~/rsshub/docker-compose.yml`，默认预热清单是 `~/rsshub/warm-routes.txt`。支持空行、`#` 开头的注释、逐行 `/gov/...` 或 `/newshub/...` 路径，以及 `http://127.0.0.1:<端口>/...` / `http://localhost:<端口>/...`；完整回环 URL 会改为当前受测容器地址。其他 URL 会被拒绝。

## 脚本怎样验收与切换

1. 取得独占锁，确认 Compose 的指定服务只有一个运行中的容器，且 Compose 镜像与正在运行的镜像一致。
2. 镜像命名为 `rsshub-newshub:<YYYYMMDD>-<8位提交号>`。Docker 构建最多 40 分钟，超时会失败；脚本不会覆盖正在运行的同名标签。
3. 从运行容器复制全部环境变量（包括 `MEMORY_MAX`）、内存/CPU 限制、网络和 DNS 设置；旁路容器发布到 `127.0.0.1` 的随机空闲端口，不占生产端口。候选和生产各自使用内存缓存，不共享正文缓存。其他 Docker 网络也会接入，但不给旁路容器生产服务的网络别名。
4. 逐条请求当前版本和候选版本，输出 HTTP 状态、条目数、完整请求耗时的对比表。每次请求连接最多 10 秒、总计最多 90 秒，不重试、不跟随重定向。每条都必须 HTTP 200，且能解析出至少一个 RSS `item`、Atom `entry` 或 JSON Feed `items` 条目；空列表、HTML 错误页和网络错误均判失败。当前版本的失败会显示，但只有候选全部通过才允许切换。
5. `--switch` 会先确认构建期间 Compose 文件未被他人改动，再原样备份为 `docker-compose.yml.bak-<时间戳>-<进程号>`，只改指定服务的 `image`，然后 `docker compose up -d --no-deps <服务>`。启动后再次逐条预热，全部通过才算切换成功。
6. 切换命令或切后检查失败、收到 INT/TERM 时，自动恢复备份并启动旧镜像。脚本退出时删除自己创建的旁路容器、下载/归档的源码和包含环境值的临时文件；保留新旧镜像及 Compose 备份。自动回滚本身失败时会输出明确错误和需恢复的备份位置。

总耗时除构建外，还取决于清单条数与源站响应；单次预热的最坏上限为“条数 × 90 秒”，切换会额外执行一轮。日志应保留完整的失败行与对比表。用管道保存日志时，可先 `set -o pipefail`，以保留脚本失败的退出状态。

## 运行约定与回滚

需要 Linux 上的 Bash、Docker Compose v2（支持 `config --format json`）、curl、Python 3、GNU `timeout`、`flock`、tar；`--repo` 还需 git。脚本不安装系统依赖。现有 `MEMORY_MAX=2048` 和容器资源上限均从运行容器继承，不自行调整。

服务需使用普通 Docker 网络，并有 IPv4 的本机可访问端口。Compose 采用常规 `services: / 服务名: / image:` 写法；通过 YAML 锚点合并 image、host 网络、共享 Redis/HTTP 缓存、多行环境值不受支持，会先报错。旁路不复制生产卷或自定义 command/entrypoint，当前 RSSHub 服务应使用镜像默认启动命令，运行配置通过 Compose 环境传入；若服务依赖挂载的 `/app/.env` 或其他文件，先扩展并审查脚本后再使用。

需要手动回滚时，在 `~/rsshub` 将所选备份恢复后重启服务，再运行现有预热检查：

```bash
cd ~/rsshub
cp docker-compose.yml.bak-<时间戳>-<进程号> docker-compose.yml
docker compose up -d --no-deps rsshub
bash warm.sh
```

脚本中自动回滚只承诺恢复 Compose 文件并执行旧服务启动，不把启动命令返回成功表述为全部路由已恢复；失败后的生产可用性仍需按日志核实。旧镜像一直保留，不执行 image prune。
