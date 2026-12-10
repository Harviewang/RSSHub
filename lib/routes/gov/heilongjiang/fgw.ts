import { htmlPolicyFeed, policyBrowserHeaders } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/fgw',
    categories: ['government'],
    example: '/gov/heilongjiang/fgw',
    name: '发展和改革委员会 - 公示公告',
    maintainers: ['Harviewang'],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '黑龙江省发展和改革委员会 - 公示公告',
            link: 'https://drc.hlj.gov.cn/drc/c111433/common_list.shtml',
            rows: '#list li',
            content: ['.article_content', '#zoom', '.TRS_Editor'],
            pageSize: 15,
            headers: policyBrowserHeaders,
        }),
};
