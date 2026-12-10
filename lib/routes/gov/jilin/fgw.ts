import { htmlPolicyFeed, policyBrowserHeaders } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/fgw',
    categories: ['government'],
    example: '/gov/jilin/fgw',
    name: '发展和改革委员会 - 通知公告',
    maintainers: ['Harviewang'],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '吉林省发展和改革委员会 - 通知公告',
            link: 'https://jldrc.jl.gov.cn/tzgg/',
            rows: '.newsList li',
            content: ['.TRS_UEDITOR', '.TRS_Editor', '#zoom'],
            pageSize: 15,
            headers: policyBrowserHeaders,
        }),
};
