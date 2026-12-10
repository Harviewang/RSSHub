import { htmlPolicyFeed } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/nyj',
    categories: ['government'],
    example: '/gov/shandong/nyj',
    name: '能源局 - 通知公告',
    maintainers: [],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '山东省能源局 - 通知公告',
            link: 'http://nyj.shandong.gov.cn/col/col59960/index.html',
            rows: 'li',
            content: ['.main-txt'],
            pageSize: 15,
            embeddedRecords: true,
        }),
};
