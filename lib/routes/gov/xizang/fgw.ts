import { load } from 'cheerio';

import { policyBrowserHeaders, policyDate, policyDetails, requestOptions } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';

const link = 'http://drc.xizang.gov.cn/zwgk_1941/tz/';

export const route: Route = {
    path: '/fgw',
    categories: ['government'],
    example: '/gov/xizang/fgw',
    name: '发展和改革委员会 - 通知公告',
    maintainers: ['Harviewang'],
    handler: async (ctx) => {
        const headers = policyBrowserHeaders;
        const response = await ofetch<string>(link, { ...requestOptions, headers });
        const $ = load(response);
        const list = $('.gl-cons-rgs li')
            .toArray()
            .filter((element) => $(element).find('a[href]').length)
            .map((element) => {
                const row = $(element);
                const anchor = row.find('a[href]').first();
                const href = anchor.attr('href')!;
                const itemLink = new URL(href, link).href;
                const year = itemLink.match(/\/((?:19|20)\d{2})\d{2}\//)?.[1];
                const date = row
                    .find('span')
                    .text()
                    .match(/\d{2}-(\d{2}-\d{2})/)?.[1];
                return { title: anchor.attr('title') || anchor.text(), link: itemLink, pubDate: policyDate(year && date ? `${year}-${date}` : undefined) };
            })
            .slice(0, Math.min(getRouteLimit(ctx, 20), 20));
        return {
            title: '西藏自治区发展和改革委员会 - 通知公告',
            link,
            language: 'zh-CN',
            sortItems: false,
            item: await policyDetails(list, ['.TRS_UEDITOR', '.TRS_Editor', '#zoom'], { headers }),
        };
    },
};
