import { load } from 'cheerio';

import type { DataItem, Route } from '@/types';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';

import { newsDate, newsDetails, newsRequestOptions } from './utils';

const link = 'http://www.gzpec.cn/information/zxtz/';

export const route: Route = {
    path: '/gzpec/notices',
    categories: ['other'],
    example: '/newshub/gzpec/notices',
    name: '广州电力交易中心 - 最新通知',
    maintainers: ['Harviewang'],
    description: '公开发布的交易通知。源站 HTTPS 证书与主机名不匹配，使用官网可访问的 HTTP 页面。公示公告栏目跳转到其他平台，不包含在此路由中。',
    handler: async (ctx) => {
        const response = await ofetch<string>(link, {
            ...newsRequestOptions,
            redirect: 'manual',
        });
        const $ = load(response);
        const seen = new Set<string>();
        const list = $('.MarkList')
            .toArray()
            .flatMap((element): DataItem[] => {
                const row = $(element);
                const anchor = row.find('.Matitle a[href]').first();
                const href = anchor.attr('href');
                if (!href) {
                    return [];
                }
                const articleLink = new URL(href, link).href;
                if (seen.has(articleLink)) {
                    return [];
                }
                seen.add(articleLink);
                return [
                    {
                        title: anchor.attr('title') || anchor.text(),
                        link: articleLink,
                        pubDate: newsDate(`${row.find('.year').text().replaceAll('/', '-')}-${row.find('.day').text()}`),
                    },
                ];
            })
            .slice(0, Math.min(getRouteLimit(ctx, 10), 10));
        return {
            title: '广州电力交易中心 - 最新通知',
            link,
            language: 'zh-CN',
            sortItems: false,
            item: await newsDetails(list, ['.rightMain .content > .txt'], { host: 'www.gzpec.cn' }),
        };
    },
};
