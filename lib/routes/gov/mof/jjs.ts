import { htmlPolicyFeed } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/jjs',
    categories: ['government'],
    example: '/gov/mof/jjs',
    name: '经济建设司 - 政策发布',
    maintainers: [],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '财政部经济建设司 - 政策发布',
            link: 'https://jjs.mof.gov.cn/zhengcefagui/',
            rows: '.liBox li',
            content: ['.TRS_Editor', '.my_doccontent'],
            pageSize: 20,
        }),
};
