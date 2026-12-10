import type { Cheerio, CheerioAPI } from 'cheerio';
import { load } from 'cheerio';
import type { AnyNode } from 'domhandler';
import type { Context } from 'hono';
import pMap from 'p-map';

import type { DataItem } from '@/types';
import cache from '@/utils/cache';
import logger from '@/utils/logger';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';
import { parseDate } from '@/utils/time';

export const newsRequestOptions = {
    timeout: 25000,
    retry: 0,
    publicOnly: true,
    headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36' },
} as const;

export function newsDate(value?: string) {
    if (value) {
        return parseDate(value.replaceAll(/年|月/g, '-').replaceAll('日', ''), undefined, 'Asia/Shanghai');
    }
}

const filePath = /\.(?:pdf|docx?|xlsx?|pptx?|wps|wpt|et|ett|dps|ofd|zip|rar|7z|tar|gz|ceb)$/i;
const escapeHtml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const normalizedText = (text: string) => text.replaceAll(/\s/g, '');

function articleUrl(link: string, host: string) {
    const url = new URL(link);
    if (!/^https?:$/.test(url.protocol) || url.hostname !== host || url.username || url.password || (url.port && url.port !== '80' && url.port !== '443')) {
        throw new Error(`Article URL must use the public website host ${host}`);
    }
    return url;
}

function isFile(url: URL) {
    return filePath.test(decodeURIComponent(url.pathname));
}

interface DetailOptions {
    host: string;
    remove?: string;
    attachments?: string;
    headers?: Record<string, string>;
    dateSelector?: string;
}

// Check every redirect before requesting it; upstream links never select another host or a file.
async function articleHtml(link: string, options: DetailOptions, redirects = 0): Promise<{ file: string } | { html: string; url: string }> {
    const url = articleUrl(link, options.host);
    if (isFile(url)) {
        return { file: url.href };
    }
    const response = await ofetch.raw<ReadableStream<Uint8Array>, 'stream'>(url.href, {
        ...newsRequestOptions,
        headers: options.headers ?? newsRequestOptions.headers,
        redirect: 'manual',
        responseType: 'stream',
        signal: AbortSignal.timeout(newsRequestOptions.timeout),
        maxResponseSize: 4 * 1024 * 1024,
    });
    if (response.status >= 300 && response.status < 400) {
        await response._data?.cancel();
        const location = response.headers.get('location');
        if (!location || redirects >= 3) {
            throw new Error(`Missing Location or too many article redirects: ${url.href}`);
        }
        return articleHtml(new URL(location, url).href, options, redirects + 1);
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(contentType)) {
        await response._data?.cancel();
        if (/^(?:application\/(?:pdf|msword|zip|x-7z-compressed|x-rar-compressed|vnd\.)|text\/csv)/i.test(contentType)) {
            return { file: url.href };
        }
        throw new Error(`Expected an HTML article at ${url.href}, received ${contentType}`);
    }
    return { html: await new Response(response._data).text(), url: url.href };
}

function cleanContent($: CheerioAPI, content: Cheerio<AnyNode>, link: string, title?: string, remove?: string) {
    content.find('script, style, meta, link, noscript, iframe, object, embed, form').remove();
    if (remove) {
        content.find(remove).remove();
    }
    content.find('h1, h2, p').each((_, element) => {
        if (normalizedText($(element).text()) === normalizedText(title ?? '')) {
            $(element).remove();
        }
    });
    content
        .find('*')
        .addBack()
        .each((_, element) => {
            if (!('attribs' in element)) {
                return;
            }
            const node = $(element);
            for (const attribute of Object.keys(element.attribs)) {
                if (attribute === 'style' || attribute.toLowerCase().startsWith('on') || attribute === 'srcdoc') {
                    node.removeAttr(attribute);
                }
            }
            for (const attribute of ['href', 'src', 'poster']) {
                const value = node.attr(attribute);
                if (value) {
                    try {
                        const url = new URL(value, link);
                        if (!/^https?:$/.test(url.protocol)) {
                            throw new Error('Non-HTTP content URL');
                        }
                        node.attr(attribute, url.href);
                    } catch {
                        node.removeAttr(attribute);
                    }
                }
            }
        });
    return content.html() || undefined;
}

export function newsBody(html: string, link: string, title?: string) {
    const $ = load(html, null, false);
    return cleanContent($, $.root(), link, title);
}

export async function newsDetails(list: DataItem[], selectors: string[], options: DetailOptions) {
    return await pMap(
        list,
        async (item) => {
            if (!item.link) {
                return item;
            }
            try {
                const initialUrl = articleUrl(item.link, options.host);
                if (isFile(initialUrl)) {
                    return { ...item, description: `<p><a href="${escapeHtml(initialUrl.href)}">${escapeHtml(item.title ?? initialUrl.href)}</a></p>` };
                }
                const detail = await cache.tryGet(`newshub-body:${item.link}`, async () => {
                    const response = await articleHtml(item.link!, options);
                    if ('file' in response) {
                        return { description: `<p><a href="${escapeHtml(response.file)}">${escapeHtml(item.title ?? response.file)}</a></p>` };
                    }
                    const $ = load(response.html);
                    const selector = selectors.find((candidate) => $(candidate).length);
                    if (!selector) {
                        throw new Error(`Article body not found at ${item.link}`);
                    }
                    const content = $(selector).first();
                    if (options.attachments) {
                        content.append($(options.attachments));
                    }
                    const description = cleanContent($, content, response.url, item.title, options.remove);
                    const date =
                        (options.dateSelector
                            ? $(options.dateSelector)
                                  .first()
                                  .text()
                                  .match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/)?.[0]
                            : undefined) ?? $('meta[name="PubDate" i], meta[name="publishdate" i], meta[property="article:published_time"]').first().attr('content');
                    return { description, date };
                });
                return { ...item, description: detail.description, pubDate: newsDate(detail.date) ?? item.pubDate };
            } catch (error) {
                logger.warn(`Unable to fetch NewsHub article ${item.link}: ${error}`);
                return item;
            }
        },
        { concurrency: 3 }
    );
}

interface ListOptions extends Omit<DetailOptions, 'host'> {
    title: string;
    link: string;
    rows: string;
    content: string[];
    pageSize?: number;
}

export async function newsList(ctx: Context, options: ListOptions) {
    const response = await ofetch<string>(options.link, { ...newsRequestOptions, headers: options.headers ?? newsRequestOptions.headers });
    const $ = load(response);
    const seen = new Set<string>();
    const list = $(options.rows)
        .toArray()
        .flatMap((element): DataItem[] => {
            const row = $(element);
            const anchor = row.is('a') ? row : row.find('a[href]').first();
            const href = anchor.attr('href');
            if (!href) {
                return [];
            }
            const link = new URL(href, options.link).href;
            if (!/^https?:/.test(link) || seen.has(link)) {
                return [];
            }
            seen.add(link);
            const date = row.text().match(/\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?/)?.[0];
            return [{ title: anchor.attr('title') || anchor.text(), link, pubDate: newsDate(date) }];
        })
        .slice(0, getRouteLimit(ctx, options.pageSize ?? 20));
    return {
        title: options.title,
        link: options.link,
        language: 'zh-CN' as const,
        item: await newsDetails(list, options.content, { ...options, host: new URL(options.link).hostname }),
    };
}
