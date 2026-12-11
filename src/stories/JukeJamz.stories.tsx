import type { Meta, StoryObj } from '@storybook/react-vite';
import App from '../App';
import { Toolbar } from '../components/Toolbar';
import { Sidebar } from '../components/Sidebar';
import { TrackTable } from '../components/TrackTable';
import { TrackInspector } from '../components/TrackInspector';
import { TransportBar } from '../components/TransportBar';
import { sampleTracks } from '../sampleData';

const meta = { title: 'JukeJamz/Application', parameters: { layout: 'fullscreen' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const FullApplication: Story = { render: () => <div className="h-screen w-screen"><App/></div> };
export const ToolbarOnly: Story = { render: () => <Toolbar search="" onSearch={()=>{}} onAdd={()=>{}} onRevealLibrary={()=>{}}/> };
export const SidebarOnly: Story = { parameters: { layout: 'centered' }, render: () => <div className="h-[650px]"><Sidebar tracks={sampleTracks} filter={{type:'all'}} onFilter={()=>{}}/></div> };
export const TrackList: Story = { render: () => <div className="h-[650px] w-[900px]"><TrackTable tracks={sampleTracks} selectedId={1} playingId={1} isPlaying={false} onSelect={()=>{}} onPlay={()=>{}}/></div> };
export const Inspector: Story = { parameters: { layout: 'centered' }, render: () => <div className="h-[720px]"><TrackInspector track={sampleTracks[0]} saving={false} deleting={false} onSave={()=>{}} onChooseCover={()=>{}} onDelete={()=>{}} onReveal={()=>{}}/></div> };
export const Transport: Story = { render: () => <TransportBar track={sampleTracks[0]} playing={false} elapsed={0} volume={.8} onToggle={()=>{}} onPrev={()=>{}} onNext={()=>{}} onSeek={()=>{}} onVolume={()=>{}}/> };
