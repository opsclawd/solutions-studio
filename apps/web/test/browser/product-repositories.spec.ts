import { expect, test } from '@playwright/test';

test.describe('Product Read-Only Repository Registration', () => {
  test('shows fail-closed error for unapproved repo and supports register, verify, initiative target selection, removal, and product isolation', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productAName = `Repo Alpha ${suffix}`;
    const productASlug = `repo-alpha-${suffix}`;
    const productBName = `Repo Beta ${suffix}`;
    const productBSlug = `repo-beta-${suffix}`;

    // 1. Create Product A and an initiative on the real orchestrator
    await page.goto('/');
    const createFormA = page.getByTestId('create-product-form');
    await createFormA.locator('input').nth(0).fill(productAName);
    await createFormA.locator('input').nth(1).fill(productASlug);
    await createFormA.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productAName);

    const initForm = page.getByTestId('create-initiative-form');
    await initForm.locator('input').nth(0).fill(`Init ${suffix}`);
    await initForm.getByRole('button', { name: 'Create Initiative' }).click();
    await expect(page.getByTestId('initiative-list')).toContainText(`Init ${suffix}`);

    // 2. Real server fail-closed check (GITHUB_ALLOWED_REPOS is unset on default test server)
    const repoForm = page.getByTestId('register-repository-form');
    await expect(repoForm).toBeVisible();
    await repoForm.locator('input').nth(0).fill('unapproved/repo');
    await repoForm.getByRole('button', { name: 'Register Repository' }).click();
    await expect(page.locator('body')).toContainText('GITHUB_ALLOWED_REPOS');

    // 3. Mock repository endpoints for deterministic UI register/verify/select/remove flow
    const nowIso = '2026-01-01T00:00:00.000Z';
    const sha1 = '1111111111111111111111111111111111111111';
    const sha2 = '2222222222222222222222222222222222222222';
    const reposByProduct = new Map<string, Record<string, unknown>[]>();
    const selectedByInit = new Map<string, string | undefined>();

    await page.route('**/api/products/*', async (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() !== 'GET' || !/^\/api\/products\/[^/]+$/.test(url.pathname)) {
        await route.fallback();
        return;
      }
      const response = await route.fetch();
      if (!response.ok()) {
        await route.fulfill({ response });
        return;
      }
      const body = (await response.json()) as {
        product?: unknown;
        initiatives?: Array<Record<string, unknown> & { id: string }>;
      };
      if (Array.isArray(body.initiatives)) {
        body.initiatives = body.initiatives.map((init) =>
          selectedByInit.has(init.id)
            ? { ...init, selectedRepositoryId: selectedByInit.get(init.id) }
            : init
        );
      }
      await route.fulfill({ response, json: body });
    });

    await page.route('**/api/products/*/repositories**', async (route) => {
      const url = new URL(route.request().url());
      const parts = url.pathname.split('/');
      const prodId = decodeURIComponent(parts[3] ?? '');
      const list = reposByProduct.get(prodId) ?? [];

      if (route.request().method() === 'GET' && url.pathname.endsWith('/snapshots')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ snapshots: [] })
        });
        return;
      }

      if (route.request().method() === 'GET' && url.pathname.endsWith('/repositories')) {
        const includeArchived = url.searchParams.get('includeArchived') === 'true';
        const filtered = includeArchived ? list : list.filter((r) => r.status === 'ACTIVE');
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ repositories: filtered })
        });
        return;
      }

      if (route.request().method() === 'POST' && url.pathname.endsWith('/repositories')) {
        const body = JSON.parse(route.request().postData() ?? '{}') as {
          repositorySlug: string;
          defaultBranch?: string;
        };
        const created = {
          id: `repo-${suffix}`,
          productId: prodId,
          provider: 'github',
          repositorySlug: body.repositorySlug,
          externalRepositoryId: '4242',
          defaultBranch: body.defaultBranch ?? 'main',
          visibility: 'public',
          accessMode: 'read-only',
          status: 'ACTIVE',
          refreshStatus: 'VERIFIED',
          lastVerifiedAt: nowIso,
          lastRefreshedAt: nowIso,
          lastVerifiedCommitSha: sha1,
          registeredAt: nowIso,
          registeredBy: 'operator'
        };
        reposByProduct.set(prodId, [...list, created]);
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            repository: created,
            verification: {
              provider: 'github',
              repositorySlug: body.repositorySlug,
              externalRepositoryId: '4242',
              defaultBranch: created.defaultBranch,
              visibility: 'public',
              commitSha: sha1,
              verifiedAt: nowIso
            }
          })
        });
        return;
      }

      if (route.request().method() === 'POST' && url.pathname.endsWith('/verify')) {
        const repoId = decodeURIComponent(parts[5] ?? '');
        const updatedList = list.map((r) =>
          r.id === repoId ? { ...r, refreshStatus: 'VERIFIED', lastVerifiedCommitSha: sha2 } : r
        );
        reposByProduct.set(prodId, updatedList);
        const updated = updatedList.find((r) => r.id === repoId);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            repository: updated,
            verification: {
              provider: 'github',
              repositorySlug: updated?.repositorySlug,
              externalRepositoryId: '4242',
              defaultBranch: 'main',
              visibility: 'public',
              commitSha: sha2,
              verifiedAt: nowIso
            }
          })
        });
        return;
      }

      if (route.request().method() === 'DELETE') {
        const repoId = decodeURIComponent(parts[5] ?? '');
        const updatedList = list.map((r) =>
          r.id === repoId
            ? { ...r, status: 'ARCHIVED', archivedAt: nowIso, archivedBy: 'operator' }
            : r
        );
        reposByProduct.set(prodId, updatedList);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(updatedList.find((r) => r.id === repoId))
        });
        return;
      }

      await route.continue();
    });

    await page.route('**/api/products/*/initiatives/*/repository', async (route) => {
      const url = new URL(route.request().url());
      const parts = url.pathname.split('/');
      const initId = decodeURIComponent(parts[5] ?? '');
      const body = JSON.parse(route.request().postData() ?? '{}') as {
        repositoryId: string | null;
      };
      selectedByInit.set(initId, body.repositoryId ?? undefined);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: initId,
          productId: decodeURIComponent(parts[3] ?? ''),
          name: `Init ${suffix}`,
          slug: `init-${suffix}`,
          lifecycleState: 'ACTIVE',
          selectedRepositoryId: body.repositoryId ?? undefined,
          createdAt: nowIso,
          createdBy: 'operator',
          updatedAt: nowIso
        })
      });
    });

    // Register & Verify
    await repoForm.locator('input').nth(0).fill('acme/solutions-studio');
    await repoForm.getByRole('button', { name: 'Register Repository' }).click();
    await expect(page.getByTestId('repository-list')).toContainText('acme/solutions-studio');
    await expect(page.getByTestId('repository-list')).toContainText('read-only');
    await expect(page.getByTestId('repository-list')).toContainText(sha1.slice(0, 12));

    await page.getByTestId(`verify-repo-repo-${suffix}`).click();
    await expect(page.getByTestId('repository-list')).toContainText(sha2.slice(0, 12));

    // Select initiative target repository
    const selectLocator = page.locator('select[aria-label^="Target repository for"]').first();
    await selectLocator.selectOption(`repo-${suffix}`);
    await expect(selectLocator).toHaveValue(`repo-${suffix}`);

    // Create Product B and confirm Product A's repository is isolated
    await createFormA.locator('input').nth(0).fill(productBName);
    await createFormA.locator('input').nth(1).fill(productBSlug);
    await createFormA.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productBName);
    await expect(page.getByTestId('repository-list')).toHaveCount(0);

    // Switch back to Product A and remove repository
    await page.getByRole('button', { name: new RegExp(productAName) }).click();
    await expect(page.getByTestId('repository-list')).toContainText('acme/solutions-studio');
    await page.getByTestId(`remove-repo-repo-${suffix}`).click();
    await expect(page.getByTestId('repository-list')).toHaveCount(0);
  });
});
