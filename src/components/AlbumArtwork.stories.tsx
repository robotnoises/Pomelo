import type { Meta, StoryObj } from '@storybook/react-vite';
import { AlbumArtwork } from './AlbumArtwork';
const meta = { title: 'JukeJamz/Album Artwork', component: AlbumArtwork, parameters: { layout: 'centered' }, args: { album: 'Frozen', className: 'h-48 w-48' } } satisfies Meta<typeof AlbumArtwork>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Frozen: Story = {};
export const Moana: Story = { args: { album: 'Moana' } };
export const DannyGo: Story = { args: { album: 'Kids Dance Party' } };
export const NeedsReview: Story = { args: { album: 'Unsorted Downloads' } };
