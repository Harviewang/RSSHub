import { load } from 'cheerio';
import type { Context } from 'hono';

import type { Route } from '@/types';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';

import { newsDate, newsDetails, newsRequestOptions } from './utils';

const link = 'http://www.cres.org.cn/xwzx/tzgg/index.html';

export const route: Route = {
    path: '/cres/notices',
    categories: ['other'],
    example: '/newshub/cres/notices',
    name: '中国可再生能源学会 - 通知公告',
    maintainers: ['Harviewang'],
    description: '公开通知公告首屏。源站 HTTPS 证书过期，使用官方 HTTP 页面。',
    handler,
};

async function handler(ctx: Context) {
    const html = await ofetch<string>(link, newsRequestOptions);
    const page = load(html);
    const unit = page('script[querydata]')
        .filter((_, el) => page(el).attr('querydata')?.includes("'tagId':'通知列表'") ?? false)
        .first();
    const queryData = unit.attr('querydata');
    if (!queryData) {
        throw new Error('CRES notice list configuration was not found on the public page');
    }
    const query = JSON.parse(queryData.replaceAll("'", '"'));
    const result = await ofetch<{ success: boolean; data: { html: string } }>('http://www.cres.org.cn/api-gateway/jpaas-publish-server/front/page/build/unit', {
        ...newsRequestOptions,
        query,
    });
    if (!result.success || !result.data?.html) {
        throw new Error('CRES public notice list did not return HTML');
    }
    const $ = load(result.data.html);
    const list = $('.news_item_frame')
        .toArray()
        .slice(0, getRouteLimit(ctx, 10))
        .map((el) => {
            const row = $(el);
            const anchor = row.find('.newsinfo a[href]').first();
            const date = `${row.find('.imgbox h5').text()}-${row.find('.imgbox h2').text()}`;
            return {
                title: anchor.find('[title]').attr('title') || anchor.text(),
                link: new URL(anchor.attr('href')!, link).href,
                pubDate: newsDate(date),
            };
        });
    return {
        title: '中国可再生能源学会 - 通知公告',
        link,
        language: 'zh-CN' as const,
        item: await newsDetails(list, ['#zoom', '.at-wz'], { host: 'www.cres.org.cn', dateSelector: '.at-tt span' }),
    };
}
