import { htmlPolicyFeed, policyBrowserHeaders } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/fgw',
    categories: ['government'],
    example: '/gov/fujian/fgw',
    name: '发展和改革委员会 - 公示公告',
    maintainers: ['Harviewang'],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '福建省发展和改革委员会 - 公示公告',
            link: 'https://fgw.fujian.gov.cn/zwgk/gsgg/',
            rows: '.list_base:first li',
            content: ['.article_content', '.TRS_UEDITOR', '.TRS_Editor', '#zoom'],
            pageSize: 15,
            scriptAttachments: true,
            headers: policyBrowserHeaders,
        }),
};
