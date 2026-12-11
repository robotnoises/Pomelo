import type { Meta, StoryObj } from '@storybook/react-vite';
import { DownloadsPane } from './DownloadsPane';
import { DownloadToast } from './DownloadToast';

const jobs = [{ id: '1', source: 'https://www.youtube.com/watch?v=example', status: 'downloading' as const, startedAt: Date.now() }];
const meta = { title: 'JukeJamz/Downloads', parameters: { layout: 'fullscreen' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Queue: Story = { render: () => <div className="h-screen w-screen"><DownloadsPane jobs={jobs}/></div> };
export const ActiveToast: Story = { render: () => <div className="h-screen w-screen bg-slate-900"><DownloadToast jobs={jobs} onOpen={()=>{}}/></div> };
