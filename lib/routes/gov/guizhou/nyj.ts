import { htmlPolicyFeed } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/nyj',
    categories: ['government'],
    example: '/gov/guizhou/nyj',
    name: '能源局 - 公示公告',
    maintainers: [],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '贵州省能源局 - 公示公告',
            link: 'https://nyj.guizhou.gov.cn/xwzx/gsgg/',
            rows: '.right_list li',
            content: ['.TRS_UEDITOR', '.TRS_Editor'],
            pageSize: 20,
        }),
};
