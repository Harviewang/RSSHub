import { htmlPolicyFeed, policyBrowserHeaders } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/fgw',
    categories: ['government'],
    example: '/gov/jiangsu/fgw',
    name: '发展和改革委员会 - 通知公告',
    maintainers: ['Harviewang'],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '江苏省发展和改革委员会 - 通知公告',
            link: 'https://fzggw.jiangsu.gov.cn/col/col284/index.html',
            rows: 'li.bt-list-new',
            content: ['.bt-content'],
            pageSize: 10,
            headers: policyBrowserHeaders,
            embeddedRecords: true,
        }),
};
