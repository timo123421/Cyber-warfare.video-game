import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { WarRoomComponent } from './war-room';
import { WebSocketService } from '../services/websocket.service';
import { of } from 'rxjs';
import { GridsterModule } from 'angular-gridster2';
import { FormsModule } from '@angular/forms';

describe('WarRoomComponent', () => {
  let component: WarRoomComponent;
  let fixture: ComponentFixture<WarRoomComponent>;
  let mockWebSocketService: any;

  beforeEach(async () => {
    mockWebSocketService = jasmine.createSpyObj(['connect', 'onMessage']);
    mockWebSocketService.onMessage.and.returnValue(of({
      tick_id: 42,
      timestamp: "2024-01-01T00:00:00Z",
      kill_chain_stage: "Lateral Movement",
      events: [{ 
        type: 'ATTACK', 
        technique: 'T1003',
        vector_type: 'Network',
        target_node_id: 'Finance-DB', 
        success: true,
        animation_trigger: { style: 'pulse_red', speed: 'fast' }
      }]
    }));

    await TestBed.configureTestingModule({
      imports: [ WarRoomComponent, GridsterModule, FormsModule ],
      providers: [
        { provide: WebSocketService, useValue: mockWebSocketService }
      ]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(WarRoomComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize the 64-player workspace layout', () => {
    expect(component.options.draggable.enabled).toBeTrue();
    expect(component.dashboard.length).toBeGreaterThan(0);
    const canvasWidget = component.dashboard.find(w => w.component === 'ThreeCanvasWidget');
    expect(canvasWidget).toBeDefined();
  });

  it('should update node colors in Three.js when a WebSocket message is received', () => {
    spyOn(component, 'updateGraphNodeColor');
    component.handleTickUpdate({
      tick_id: 42,
      events: [{ type: 'ATTACK', target_node_id: 'Finance-DB', success: true }]
    });
    expect(component.updateGraphNodeColor).toHaveBeenCalledWith('Finance-DB', 'RED');
  });

  it('should bypass auth when the Dev Bypass flag is triggered', () => {
    const storeSpy = spyOn(localStorage, 'setItem');
    component.enterTestMode();
    expect(storeSpy).toHaveBeenCalledWith('jwt_token', jasmine.stringMatching(/^eyJ/));
    expect(component.currentUser.role).toBe('Admin');
  });

  it('should update UI when TIBER-EU phase changes', fakeAsync(() => {
    // This test assumes a method to handle phase changes exists or will be added.
    // For now, I'll simulate the component's state update.
    component.handleTickUpdate({
      white_team_state: { tiber_eu_phase: 'Testing' }
    });
    fixture.detectChanges();
    tick();
    // Add expectation here based on how TIBER phase is displayed
  }));

  it('should receive data for GRC penalties', fakeAsync(() => {
    component.handleTickUpdate({
      white_team_state: { grc_impact: { simulated_fines_usd: 5000 } }
    });
    fixture.detectChanges();
    tick();
    // Add expectation here based on how GRC penalties are displayed
  }));
});
