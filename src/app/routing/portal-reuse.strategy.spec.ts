import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, RouteReuseStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PortalReuseStrategy } from '@routing/portal-reuse.strategy';

/** Stands in for a portal page. */
@Component({ selector: 'app-test-portal', template: '<p>Page</p>' })
class TestPortal {
  public readonly route: ActivatedRoute = inject(ActivatedRoute);
}

/** A different page. */
@Component({ selector: 'app-test-other', template: '<p>Page</p>' })
class TestOther {}

describe('PortalReuseStrategy', () => {
  it('keeps the page and updates its route data', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'a', component: TestPortal, data: { page: 'one' } },
          { path: 'b', component: TestPortal, data: { page: 'two' } },
          { path: 'c', component: TestOther },
        ]),
        { provide: RouteReuseStrategy, useExisting: PortalReuseStrategy },
      ],
    });
    const harness: RouterTestingHarness = await RouterTestingHarness.create();
    const first: TestPortal = await harness.navigateByUrl('/a', TestPortal);
    const pages: string[] = [];
    first.route.data.subscribe((data) => pages.push(data['page']));

    expect(await harness.navigateByUrl('/b', TestPortal)).toBe(first);
    expect(pages).toEqual(['one', 'two']);

    await harness.navigateByUrl('/c', TestOther);
    expect(await harness.navigateByUrl('/a', TestPortal)).not.toBe(first);
  });
});
