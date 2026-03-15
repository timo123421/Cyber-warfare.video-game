import { Routes } from '@angular/router';
import { DashboardComponent } from './dashboard';
import { LoginComponent } from './login';
import { WarRoomComponent } from './war-room';
import { LobbyComponent } from './lobby';
import { WarRoomMultiplayerComponent } from './war-room-multiplayer';
import { CampaignHubComponent } from './campaign-hub';
import { MissionViewComponent } from './mission-view';
import { GhostMachineViewComponent } from './ghost-machine-view';
import { HeistViewComponent } from './heist-view';
import { HordeViewComponent } from './horde-view';
import { InfamyLeaderboardComponent } from './infamy-leaderboard';
import { CosmeticsShopComponent } from './cosmetics-shop';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'lobby', component: LobbyComponent },
  { path: 'match/:id', component: WarRoomMultiplayerComponent },
  { path: 'ghost/:id', component: GhostMachineViewComponent },
  { path: 'heist/:id', component: HeistViewComponent },
  { path: 'horde/:id', component: HordeViewComponent },
  { path: 'campaign', component: CampaignHubComponent },
  { path: 'campaign/mission/:id', component: MissionViewComponent },
  { path: 'leaderboard', component: InfamyLeaderboardComponent },
  { path: 'cosmetics', component: CosmeticsShopComponent },
  { path: 'dashboard', component: DashboardComponent },
  { path: 'war-room', component: WarRoomComponent },
  { path: '', redirectTo: '/lobby', pathMatch: 'full' },
  { path: '**', redirectTo: '/lobby' },
];
