import { policyBrowserHeaders, policyDate, policyDetails, requestOptions } from '@/routes/gov/policy-utils';
import type { DataItem, Route } from '@/types';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';

interface SearchResponse {
    errcode: number;
    data: { list: Array<{ title: string; url: string; post_url?: string; pub_time?: string }> };
}

const link = 'https://drc.gd.gov.cn/wjcx/index.html';

export const route: Route = {
    path: '/drc/wjcx',
    categories: ['government'],
    example: '/gov/gd/drc/wjcx',
    name: '发展和改革委员会 - 文件查询',
    maintainers: ['Harviewang'],
    description: '文件查询入口跳转至广东省统一搜索平台，订阅其“政策文件”首屏，按发布时间排序。',
    handler: async (ctx) => {
        const headers = policyBrowserHeaders;
        const response = await ofetch<SearchResponse>('https://search.gd.gov.cn/api/search/filesub', {
            ...requestOptions,
            headers,
            method: 'POST',
            body: {
                site_id: 135,
                keywords: ' ',
                sort: 'time',
                range: 'site',
                position: 'title',
                page: 1,
                recommand: 1,
                gdbsDivision: '440000',
                gdbsOrgNum: '006939756',
                service_area: 1,
            },
        });
        if (response.errcode !== 0 || !Array.isArray(response.data?.list)) {
            throw new Error('Guangdong policy search returned an invalid response');
        }
        const seen = new Set<string>();
        const list = response.data.list
            .flatMap((item): DataItem[] => {
                const itemLink = item.post_url || item.url;
                if (!itemLink || seen.has(itemLink)) {
                    return [];
                }
                seen.add(itemLink);
                return [{ title: item.title, link: itemLink, pubDate: policyDate(item.pub_time) }];
            })
            .slice(0, Math.min(getRouteLimit(ctx, 20), 20));
        return {
            title: '广东省发展和改革委员会 - 文件查询',
            link,
            language: 'zh-CN',
            sortItems: false,
            item: await policyDetails(list, ['#content1'], { headers, remove: '#xxddk' }),
        };
    },
};
