import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { SimulationService } from './simulation.service';
import { AgentOrchestratorService } from './agent-orchestrator.service';

describe('SimulationService', () => {
  let service: SimulationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [SimulationService, AgentOrchestratorService]
    });
    service = TestBed.inject(SimulationService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should initialize with default scenario', () => {
    expect(service.currentScenario()).toBe('corporate');
  });

  it('should update stats correctly', () => {
    service.nodes.set([
      { id: '1', label: 'Node 1', type: 'server', status: 'infected' },
      { id: '2', label: 'Node 2', type: 'server', status: 'monitored' }
    ]);
    service.updateStats();
    expect(service.stats().compromisedHosts).toBe(1);
    expect(service.stats().securedHosts).toBe(1);
  });
});
