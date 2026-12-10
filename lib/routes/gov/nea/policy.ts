import { load } from 'cheerio';

import InvalidParameterError from '@/errors/types/invalid-parameter';
import { policyDate, policyDetails, requestOptions } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';

const columns = { zxwj: '最新文件', tz: '通知', gg: '公告' };

export const route: Route = {
    path: '/policy/:category',
    categories: ['government'],
    example: '/gov/nea/policy/zxwj',
    name: '最新文件、通知与公告',
    parameters: {
        category: {
            description: '栏目',
            options: [
                { value: 'zxwj', label: '最新文件' },
                { value: 'tz', label: '通知' },
                { value: 'gg', label: '公告' },
            ],
        },
    },
    maintainers: [],
    radar: [{ source: ['www.nea.gov.cn/policy/:category.htm'], target: '/policy/:category' }],
    async handler(ctx) {
        const category = ctx.req.param('category');
        if (!category || !Object.hasOwn(columns, category)) {
            throw new InvalidParameterError('Unknown column. Use zxwj, tz or gg.');
        }
        const link = `https://www.nea.gov.cn/policy/${category}.htm`;
        return {
            title: `国家能源局 - ${columns[category as keyof typeof columns]}`,
            link,
            language: 'zh-CN',
            sortItems: false,
            item: await neaPolicyItems(link, Math.min(getRouteLimit(ctx, category === 'gg' ? 15 : 25), 25)),
        };
    },
};

interface NeaResponse {
    datasource: Array<{ title: string; publishUrl: string; publishTime: string }>;
}

export async function neaPolicyItems(link: string, limit: number) {
    const response = await ofetch<string>(link, requestOptions);
    const $ = load(response);
    const sourceId = $('#showData0').attr('data')?.split(':').pop();
    if (!sourceId) {
        throw new Error(`List data source not found at ${link}`);
    }
    const json = await ofetch<NeaResponse>(new URL(`ds_${sourceId}.json`, link).href, requestOptions);
    const seen = new Set<string>();
    const list = json.datasource.slice(0, limit).flatMap((entry) => {
        if (!entry.publishUrl) {
            return [];
        }
        const itemLink = new URL(entry.publishUrl, link).href;
        if (seen.has(itemLink)) {
            return [];
        }
        seen.add(itemLink);
        return { title: load(entry.title).text(), link: itemLink, pubDate: policyDate(entry.publishTime) };
    });
    return policyDetails(list, ['#detailContent', '.article-content']);
}
