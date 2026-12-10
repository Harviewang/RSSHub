import { htmlPolicyFeed, policyBrowserHeaders } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/fgw',
    categories: ['government'],
    example: '/gov/yunnan/fgw',
    name: '发展和改革委员会 - 通知公告',
    maintainers: ['Harviewang'],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '云南省发展和改革委员会 - 通知公告',
            link: 'https://yndrc.yn.gov.cn/zwgk/fdzdgknr/tzgg/',
            rows: '.scroll_wrap li',
            content: ['.TRS_UEDITOR', '.TRS_Editor', '#zoom', '.article_content'],
            pageSize: 25,
            headers: policyBrowserHeaders,
        }),
};
