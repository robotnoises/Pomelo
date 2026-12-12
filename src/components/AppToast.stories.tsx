import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppToast } from './AppToast';

const meta = { title: 'Pomelo/Notifications', component: AppToast, args: { onDismiss: () => undefined } } satisfies Meta<typeof AppToast>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Success: Story = { args: { message: 'Download complete and added to Unsorted Tracks', tone: 'success' } };
export const Error: Story = { args: { message: 'This media is unavailable', tone: 'error' } };
