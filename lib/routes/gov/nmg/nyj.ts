import { htmlPolicyFeed } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/nyj',
    categories: ['government'],
    example: '/gov/nmg/nyj',
    name: '能源局 - 通知公告',
    maintainers: [],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '内蒙古自治区能源局 - 通知公告',
            link: 'https://nyj.nmg.gov.cn/tzgg/',
            rows: '.BuYuJue li',
            content: ['#pare', '.TRS_UEDITOR', '.TRS_Editor'],
            pageSize: 20,
        }),
};
