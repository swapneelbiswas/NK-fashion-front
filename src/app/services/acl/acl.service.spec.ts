import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AclService } from '@services/acl/acl.service';

describe('AclService', () => {
  let acl: AclService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    acl = TestBed.inject(AclService);
    backend = TestBed.inject(HttpTestingController);
  });

  it('uses acl.json once loaded', () => {
    acl.loadAcl().subscribe();
    backend
      .expectOne('/assets/data/acl.json')
      .flush({ roles: { cashier: { allowedPages: ['only-this'] } }, aliases: {} });
    expect(acl.getAllowedPages('cashier')).toEqual(['only-this']);
  });

  it('keeps the built-in permissions if acl.json is missing', () => {
    const before: string[] = acl.getAllowedPages('cashier');
    acl.loadAcl().subscribe();
    backend
      .expectOne('/assets/data/acl.json')
      .flush(null, { status: 404, statusText: 'Not Found' });
    expect(before.length).toBeGreaterThan(0);
    expect(acl.getAllowedPages('cashier')).toEqual(before);
  });
});
