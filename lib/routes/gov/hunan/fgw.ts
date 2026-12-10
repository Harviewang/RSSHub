import { htmlPolicyFeed, policyBrowserHeaders } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/fgw',
    categories: ['government'],
    example: '/gov/hunan/fgw',
    name: '发展和改革委员会 - 通知公告',
    maintainers: ['Harviewang'],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '湖南省发展和改革委员会 - 通知公告',
            link: 'https://fgw.hunan.gov.cn/fgw/xxgk_70899/tzgg/newxxgklist_nochn.html',
            rows: '.hy-list-text li',
            content: ['#j-show-body', '.TRS_UEDITOR', '.TRS_Editor', '#zoom'],
            pageSize: 20,
            preferListDate: true,
            headers: policyBrowserHeaders,
            dateSelector: 'small',
        }),
};
