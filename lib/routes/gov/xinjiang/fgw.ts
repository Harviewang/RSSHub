import { htmlPolicyFeed, policyBrowserHeaders } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/fgw',
    categories: ['government'],
    example: '/gov/xinjiang/fgw',
    name: '发展和改革委员会 - 公示公告',
    maintainers: ['Harviewang'],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '新疆维吾尔自治区发展和改革委员会 - 公示公告',
            link: 'https://xjdrc.xinjiang.gov.cn/xjfgw/c108299/common_list.shtml',
            rows: '#list-data .list li',
            content: ['[data-article="content"]', '#zoom', '.TRS_Editor'],
            pageSize: 20,
            preferListDate: true,
            headers: policyBrowserHeaders,
        }),
};
