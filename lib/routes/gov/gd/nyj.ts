import { htmlPolicyFeed } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/nyj',
    categories: ['government'],
    example: '/gov/gd/nyj',
    name: '能源局 - 通知公告',
    maintainers: [],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '广东省能源局 - 通知公告',
            link: 'https://drc.gd.gov.cn/snyj/tzgg/index.html',
            rows: '.comlist1 li',
            content: ['#content1'],
            remove: '#xxddk',
            pageSize: 20,
        }),
};
