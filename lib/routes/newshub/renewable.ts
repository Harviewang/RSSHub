import pMap from 'p-map';

import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import logger from '@/utils/logger';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';

import { newsBody, newsDate, newsRequestOptions } from './utils';

const baseUrl = 'https://www.renewable.org.cn';
const link = `${baseUrl}/BusinessCenter?type=web_industry_data`;
const escapeHtml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

interface IndustryRecord {
    id: number;
    noticeTitle: string;
    releaseTime?: string;
    noticeType?: string;
    noticeContent?: string;
    filePaths?: string;
}

interface Attachment {
    name?: string;
    url: string;
}

function attachmentHtml(value?: string) {
    if (!value) {
        return '';
    }
    const files: Attachment[] = JSON.parse(value);
    // Links remain in the feed; attachment targets are never requested.
    return files
        .map((file) => {
            const url = new URL(file.url.startsWith('/profile/') ? `/prod-api${file.url}` : file.url, baseUrl);
            if (!/^https?:$/.test(url.protocol)) {
                return '';
            }
            return `<p><a href="${escapeHtml(url.href)}">${escapeHtml(file.name || url.href)}</a></p>`;
        })
        .join('');
}

export const route: Route = {
    path: '/renewable/industry-data',
    categories: ['other'],
    example: '/newshub/renewable/industry-data',
    name: '可再生能源信息管理中心 - 行业数据',
    maintainers: ['Harviewang'],
    description: '公开发布的绿证核发交易数据和新能源项目建档立卡公告。只请求官网公开 API 的第一页，附件只提供链接。',
    handler: async (ctx) => {
        const response = await ofetch<{ code: number; rows: IndustryRecord[] }>(`${baseUrl}/prod-api/view/work/list`, {
            ...newsRequestOptions,
            redirect: 'manual',
            query: { modelType: 'web_industry_data', pageNum: 1, pageSize: 10 },
        });
        if (response.code !== 200 || !Array.isArray(response.rows)) {
            throw new Error('The public industry-data API did not return an article list');
        }
        const records = response.rows.filter((record) => /^[1-9]\d*$/.test(String(record.id))).slice(0, Math.min(getRouteLimit(ctx, 10), 10));
        const items = await pMap(
            records,
            async (record): Promise<DataItem> => {
                const item = {
                    title: record.noticeTitle,
                    link: `${link}&id=${record.id}`,
                    pubDate: newsDate(record.releaseTime),
                    category: record.noticeType ? [record.noticeType] : undefined,
                };
                try {
                    const detail = await cache.tryGet(`newshub-renewable-body:${record.id}`, async () => {
                        // A numeric ID selects a fixed same-host JSON endpoint, never an upstream URL.
                        const result = await ofetch<{ code: number; data: IndustryRecord }>(`${baseUrl}/prod-api/view/work/${record.id}`, {
                            ...newsRequestOptions,
                            redirect: 'manual',
                        });
                        if (result.code !== 200 || !result.data?.noticeContent) {
                            throw new Error(`Public article content not found for ID ${record.id}`);
                        }
                        return {
                            description: newsBody(result.data.noticeContent + attachmentHtml(result.data.filePaths), item.link, record.noticeTitle),
                            date: result.data.releaseTime,
                        };
                    });
                    return { ...item, description: detail.description, pubDate: newsDate(detail.date) ?? item.pubDate };
                } catch (error) {
                    logger.warn(`Unable to fetch public renewable-energy article ${record.id}: ${error}`);
                    return item;
                }
            },
            { concurrency: 3 }
        );
        return { title: '可再生能源信息管理中心 - 行业数据', link, language: 'zh-CN', sortItems: false, item: items };
    },
};
