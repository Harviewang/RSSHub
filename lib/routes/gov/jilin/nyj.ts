import { htmlPolicyFeed } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/nyj',
    categories: ['government'],
    example: '/gov/jilin/nyj',
    name: '能源局 - 政策法规',
    maintainers: [],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '吉林省能源局 - 政策法规',
            link: 'https://nyj.jl.gov.cn/zwgk/zcfg/',
            rows: '.list li.normal_li',
            content: ['#zoom'],
            attachments: '.appendix',
            pageSize: 20,
            yearFromLink: true,
        }),
};
