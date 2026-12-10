import { policyDate, policyDetails, requestOptions } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';

interface PolicyResponse {
    content: Array<{ title: string; url: string; releaseTime: string }>;
}

export const route: Route = {
    path: '/zcfg',
    categories: ['government'],
    example: '/gov/forestry/zcfg',
    name: '政策法规',
    maintainers: [],
    async handler(ctx) {
        const rootUrl = 'https://www.forestry.gov.cn';
        const response = await ofetch<PolicyResponse>(`${rootUrl}/content/search`, {
            ...requestOptions,
            query: { siteId: 1, channelIds: '3949,3950,3951,5925,5129', orderBy: 27, page: 1, size: 15 },
        });
        const list = response.content.slice(0, Math.min(getRouteLimit(ctx, 15), 15)).map((entry) => ({
            title: entry.title,
            link: new URL(entry.url, rootUrl).href,
            pubDate: policyDate(entry.releaseTime),
        }));
        return {
            title: '国家林业和草原局 - 政策法规',
            link: `${rootUrl}/govpublic-index.htm`,
            language: 'zh-CN',
            sortItems: false,
            item: await policyDetails(list, ['#substrContent', '.TRS_Editor']),
        };
    },
};
