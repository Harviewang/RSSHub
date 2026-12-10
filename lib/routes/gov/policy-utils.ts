import { load } from 'cheerio';
import type { Context } from 'hono';
import JSON5 from 'json5';
import pMap from 'p-map';

import type { DataItem } from '@/types';
import cache from '@/utils/cache';
import logger from '@/utils/logger';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';
import { parseDate } from '@/utils/time';

export const requestOptions = { timeout: 10000, retry: 0 } as const;
export const policyBrowserHeaders = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36' };

export function policyDate(value?: string) {
    if (!value) {
        return;
    }
    return parseDate(value.replaceAll(/年|月/g, '-').replaceAll('日', ''), undefined, 'Asia/Shanghai');
}

interface HtmlPolicyOptions {
    title: string;
    link: string;
    rows: string;
    content: string[];
    pageSize?: number;
    embeddedRecords?: boolean;
    yearFromLink?: boolean;
    remove?: string;
    attachments?: string;
    headers?: Record<string, string>;
    dateSelector?: string;
    preferListDate?: boolean;
    scriptAttachments?: boolean;
}

export async function htmlPolicyFeed(ctx: Context, options: HtmlPolicyOptions) {
    let response = await ofetch<string>(options.link, { ...requestOptions, headers: options.headers });
    if (options.embeddedRecords) {
        // JPage embeds the first three UI pages in XML; expose only its first page.
        response = response
            .matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)
            .toArray()
            .map((match) => match[1])
            .join('');
    }
    const $ = load(response);
    const seen = new Set<string>();
    const list = $(options.rows)
        .toArray()
        .flatMap((element): DataItem[] => {
            const row = $(element);
            const anchor = row.find('a[href]').first();
            const href = anchor.attr('href');
            if (!href) {
                return [];
            }
            const link = new URL(href, options.link).href;
            if (!/^https?:/.test(link) || seen.has(link)) {
                return [];
            }
            seen.add(link);
            const dateText = row.find(options.dateSelector ?? 'span, i').text();
            let date = dateText.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/)?.[0];
            if (!date && options.yearFromLink) {
                const monthDay = dateText.match(/\d{2}-\d{2}/)?.[0];
                const year = link.match(/\/((?:19|20)\d{2})\d{2}\//)?.[1];
                date = monthDay && year ? `${year}-${monthDay}` : undefined;
            }
            return [{ title: anchor.attr('title') || anchor.text(), link, pubDate: policyDate(date) }];
        })
        .slice(0, Math.min(getRouteLimit(ctx, options.pageSize ?? 20), options.pageSize ?? 20));

    return {
        title: options.title,
        link: options.link,
        language: 'zh-CN' as const,
        sortItems: false,
        item: await policyDetails(list, options.content, options),
    };
}

const normalizedText = (text: string) => text.replaceAll(/\s/g, '');

// Detail links come from upstream content: only follow government sites, never files.
const fileLink = /\.(?:pdf|docx?|xlsx?|wps|et|ofd|zip|rar|7z|ceb)(?:$|[?#])/i;
const escapeHtml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
function detailFetchable(link?: string) {
    if (!link) {
        return false;
    }
    try {
        const url = new URL(link);
        return /^https?:$/.test(url.protocol) && /(?:^|\.)gov\.cn$/i.test(url.hostname) && !fileLink.test(url.pathname);
    } catch {
        return false;
    }
}

export async function policyDetails(list: DataItem[], selectors: string[], options: { remove?: string; attachments?: string; headers?: Record<string, string>; preferListDate?: boolean; scriptAttachments?: boolean } = {}) {
    return await pMap(
        list,
        async (item) => {
            if (!detailFetchable(item.link)) {
                // Keep the item; a direct file link is exposed as the body so downstream can download it.
                return fileLink.test(item.link ?? '') ? { ...item, description: `<p><a href="${escapeHtml(item.link!)}">${escapeHtml(item.title ?? item.link!)}</a></p>` } : item;
            }
            try {
                const detail = await cache.tryGet(`gov-policy-body:${item.link}`, async () => {
                    const response = await ofetch<string>(item.link!, { ...requestOptions, publicOnly: true, headers: options.headers });
                    const $ = load(response);
                    const selector = selectors.find((candidate) => $(candidate).length);
                    if (!selector) {
                        throw new Error(`Article body not found at ${item.link}`);
                    }
                    const content = $(selector).first();
                    if (options.attachments) {
                        content.append($(options.attachments));
                    }
                    if (options.scriptAttachments) {
                        // Fujian exposes attachment metadata as a JS literal, not as rendered anchors.
                        const literal = response.match(/\bvar\s+fLinks\s*=\s*(\[[\s\S]*?\])\s*(?:;|\n)/)?.[1];
                        const files: Array<{ link: string; name?: string }> = literal ? JSON5.parse(literal) : [];
                        for (const file of files) {
                            const url = new URL(file.link, item.link);
                            if (/^https?:$/.test(url.protocol) && fileLink.test(url.pathname)) {
                                content.append(`<p><a href="${escapeHtml(url.href)}">${escapeHtml(file.name ?? url.href)}</a></p>`);
                            }
                        }
                    }
                    content.find('script, style, meta, link, noscript, iframe').remove();
                    if (options.remove) {
                        $(options.remove, content).remove();
                    }
                    // Some publishers repeat the headline inside the article body.
                    content.find('h1, h2, p').each((_, element) => {
                        if (normalizedText($(element).text()) === normalizedText(item.title ?? '')) {
                            $(element).remove();
                        }
                    });
                    content.find('a[href], img[src]').each((_, element) => {
                        const node = $(element);
                        const attribute = element.tagName === 'a' ? 'href' : 'src';
                        const value = node.attr(attribute);
                        if (value) {
                            try {
                                node.attr(attribute, new URL(value, item.link).href);
                            } catch {
                                node.removeAttr(attribute);
                            }
                        }
                    });
                    const date = $('meta[name="PubDate" i], meta[name="publishdate" i]').first().attr('content');
                    return { description: content.html() || undefined, date };
                });
                return { ...item, description: detail.description, pubDate: options.preferListDate ? (item.pubDate ?? policyDate(detail.date)) : (policyDate(detail.date) ?? item.pubDate) };
            } catch (error) {
                logger.warn(`Unable to fetch government article ${item.link}: ${error}`);
                return item;
            }
        },
        { concurrency: 5 }
    );
}
