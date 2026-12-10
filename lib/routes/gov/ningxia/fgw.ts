import { htmlPolicyFeed, policyBrowserHeaders } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/fgw',
    categories: ['government'],
    example: '/gov/ningxia/fgw',
    name: '发展和改革委员会 - 通知公告',
    maintainers: ['Harviewang'],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '宁夏回族自治区发展和改革委员会 - 通知公告',
            link: 'https://fzggw.nx.gov.cn/tzgg/',
            rows: '.newslist li',
            content: ['.TRS_UEDITOR', '.TRS_Editor', '#zoom'],
            pageSize: 20,
            headers: policyBrowserHeaders,
        }),
};
