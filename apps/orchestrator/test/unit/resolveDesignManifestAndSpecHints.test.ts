import { describe, expect, it } from 'vitest';
import type { EpicBehavioralSpecRevision } from '@solutions-studio/domain';
import {
  extractBehavioralSpecRouteAndViewportHints,
  findMatchingManifestScreen,
  parseScreenManifestJson,
  resolveScreenRouteAndViewports
} from '../../src/application/use-cases/epic-compilation/resolveDesignManifestAndSpecHints.js';

describe('resolveDesignManifestAndSpecHints (#245)', () => {
  it('parses screen-manifest.json with canonical routes, state-variant inheritance, and viewports', () => {
    const manifest = parseScreenManifestJson(
      JSON.stringify({
        viewports: ['desktop-1280', 'tablet-820'],
        screens: [
          {
            screenId: 'morning-dashboard',
            label: 'Morning Dashboard',
            route: '/',
            states: ['loading', 'success'],
            assetPaths: ['screens/morning-dashboard.png']
          },
          {
            screenId: 'morning-sync-failed',
            label: 'Morning Sync Failed',
            parentScreenId: 'morning-dashboard',
            state: 'error',
            assetPath: 'screens/morning-sync-failed.png'
          },
          {
            screenId: 'all-tasks-overview',
            label: 'All Tasks Overview',
            path: '/tasks',
            viewport: 'desktop-1280',
            file: 'screens/tasks.png'
          }
        ]
      })
    );

    expect(manifest).toBeDefined();
    expect(manifest!.topLevelViewports).toEqual(['desktop-1280', 'tablet-820']);
    expect(manifest!.screens).toHaveLength(3);

    const dashboard = findMatchingManifestScreen(manifest, {
      screenId: 'morning-dashboard'
    });
    const syncFailed = findMatchingManifestScreen(manifest, {
      assetRelativePath: 'screens/morning-sync-failed.png'
    });
    const tasks = findMatchingManifestScreen(manifest, {
      screenId: 'all-tasks-overview'
    });

    expect(dashboard?.route).toBe('/');
    expect(syncFailed?.route).toBe('/');
    expect(tasks?.route).toBe('/tasks');
    expect(tasks?.viewports).toEqual(['desktop-1280']);
  });

  it('rejects unsafe external routes in screen-manifest.json and handles invalid JSON', () => {
    expect(parseScreenManifestJson('{not-valid')).toBeUndefined();

    const manifest = parseScreenManifestJson(
      JSON.stringify({
        screens: [
          {
            screenId: 'unsafe-screen',
            route: 'https://evil.example.com/phish'
          }
        ]
      })
    );
    expect(manifest?.screens[0]?.route).toBeUndefined();
  });

  it('extracts canonical routes and desktop/tablet breakpoints from Behavioral Spec without injecting mobile-375', () => {
    const spec = {
      sections: [
        {
          sectionKey: 'ui-and-navigation',
          title: 'UI & Navigation',
          applicability: 'applicable',
          summary:
            'Primary morning dashboard renders at `/` (with error states rendered on `/`), tasks at `/tasks`, and handled items at `/handled`.',
          clauses: [
            {
              clauseId: 'CL-1',
              sectionKey: 'ui-and-navigation',
              statement:
                'Responsive breakpoints target desktop (>=1024px at 1280px) and tablet (768–1023px at 820px), with no mobile target.',
              behaviorChangeKind: 'new-behavior',
              authorityStatus: 'canonical-approved',
              requirementRevisionIds: [],
              policyConstraintRevisionIds: [],
              sourceRefs: [],
              observedRepoRefs: [],
              designRefs: []
            }
          ]
        }
      ],
      uiContext: {
        uiApplicability: 'applicable',
        designReferences: [],
        knownInteractions: [
          {
            interactionId: 'INT-1',
            screenId: 'all-tasks-overview',
            trigger: 'Navigate to /tasks',
            expectedBehavior: 'Renders tasks list',
            stateRequirements: ['loading', 'empty', 'error', 'success'],
            authorityStatus: 'canonical-approved',
            requirementRevisionIds: []
          }
        ],
        unresolvedBehavioralGaps: []
      }
    } as unknown as EpicBehavioralSpecRevision;

    const hints = extractBehavioralSpecRouteAndViewportHints(spec);
    expect(hints.routes).toContain('/');
    expect(hints.routes).toContain('/tasks');
    expect(hints.routes).toContain('/handled');
    expect(hints.viewports).toEqual(['desktop-1280', 'tablet-820']);
    expect(hints.viewports).not.toContain('mobile-375');

    const resolved = resolveScreenRouteAndViewports({
      screenId: 'all-tasks-overview',
      label: 'All Tasks Overview',
      specHints: hints
    });
    expect(resolved.route).toBe('/tasks');
    expect(resolved.viewports).toEqual(['desktop-1280', 'tablet-820']);
  });

  it('falls back to /${screenId} and [mobile-375, desktop-1280] only when neither manifest nor spec declares them', () => {
    const emptyHints = extractBehavioralSpecRouteAndViewportHints(undefined);
    const resolved = resolveScreenRouteAndViewports({
      screenId: 'settings-panel',
      label: 'Settings Panel',
      specHints: emptyHints
    });
    expect(resolved.route).toBe('/settings-panel');
    expect(resolved.viewports).toEqual(['mobile-375', 'desktop-1280']);
  });
});
