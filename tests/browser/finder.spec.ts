import { expect, test, type Page } from '@playwright/test';

type Journey = Record<string, string[]>;
const employee = (job: string[]): Journey => ({ audience: ['employees-m365'], direction: ['employee'], job });
const process = (complexity: string, audience = 'employees-m365'): Journey => ({
  audience: [audience], ...(audience === 'employees-m365' ? { direction: ['organization'] } : {}), complexity: [complexity],
});

test.use({ colorScheme: 'light', contextOptions: { reducedMotion: 'reduce' } });

test.beforeEach(async ({ page }) => {
  await page.route(/https:\/\/(?:[^/]+\.)?clarity\.ms\//, route =>
    route.fulfill({ contentType: 'application/javascript', body: '' }));
});

async function answer(page: Page, question: string, values: string[]) {
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', question);
  await expect(page.locator('details:not(.help)')).toHaveCount(0);
  if (await page.locator('.help').count()) {
    await expect(page.locator('.help summary')).toBeVisible();
    await expect(page.locator('.help p')).toBeHidden();
  }
  const before = page.url();
  for (const value of await page.locator('#guide-form input[type="checkbox"]:checked').evaluateAll(inputs =>
    inputs.map(input => (input as HTMLInputElement).value))) {
    if (!values.includes(value)) await page.locator(`input[name="${question}"][value="${value}"]`).uncheck();
  }
  for (const value of values) await page.locator(`input[name="${question}"][value="${value}"]`).check();
  expect(page.url()).toBe(before);
  await page.locator('#continue').click();
  await expect(page.locator('h1')).toBeFocused();
}

async function journey(page: Page, input: Journey, solution: string) {
  await page.goto('');
  await page.reload();
  for (const [question, values] of Object.entries(input)) await answer(page, question, values);
  await expect(page.locator('h1')).toHaveAttribute('data-solution', solution);
  await expect(page).toHaveTitle('Suggested approach | Agent platform guidance');
  await expect(page.locator('#guide-form')).toHaveCount(0);
  await expect(page.locator('#fit-detail .answer-summary')).toHaveCount(1);
  await expect(page.locator('.answer-summary')).toBeVisible();
  await expect(page.locator('details, summary')).toHaveCount(0);
  for (const option of await page.locator('[data-extension-option]').all()) {
    await expect(option.locator('h3')).toBeVisible();
    await expect(option.locator('.extension-explanation-content')).toBeVisible();
  }
  await expect(page.locator('#custom-detail, .important, [data-extend]')).toHaveCount(0);
  await expect(page.locator('a[href$="#compare"]')).toHaveCount(0);
  for (const approach of await page.locator('#primary-option, #viable-options .recommendation-item').all()) {
    await expect(approach.locator('[data-component="configuration"] dt')).toHaveText('Build and configure');
    await expect(approach.locator('[data-component="extensibility"] dt')).toHaveText('Extensibility options');
    await expect(approach.locator('[data-component="considerations"] dt')).toHaveText('Considerations');
    await expect(approach.locator('.documentation-links a').filter({ hasText: /licensing/i })).toHaveCount(1);
  }
  await expect(page.locator('.shared-consideration')).toContainText('For all approaches:');
  await expect(page.locator('.disclaimer a').filter({ hasText: 'Choose where to build your agent' })).toHaveAttribute('href', 'https://learn.microsoft.com/en-us/agents/agentic-choice/');
  await expect(page.locator('.disclaimer a').filter({ hasText: 'Prerequisites, ownership, and production readiness' })).toHaveAttribute('href', 'https://learn.microsoft.com/en-us/agents/agentic-choice/agent-prerequisites-overview');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function backTo(page: Page, question: string) {
  for (let count = 0; count < 4; count++) {
    const before = page.url();
    await page.locator('.back-control').click();
    await expect(page).not.toHaveURL(before);
    if (await page.locator('#guide-form').getAttribute('data-question') === question) return;
  }
  throw new Error(`Back did not reach ${question}`);
}

test('Clarity queues wizard journeys without granting cookie consent', async ({ page }) => {
  const tags: string[] = [];
  page.on('request', request => {
    if (request.url().startsWith('https://www.clarity.ms/tag/')) tags.push(request.url());
  });
  const calls = () => page.evaluate(() => (window.clarity?.q ?? []).map(args => Array.from(args)));
  await page.goto('');
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'audience');
  await expect.poll(() => tags).toEqual(['https://www.clarity.ms/tag/zwg4y7mzdk']);
  await expect(page.locator('script[src="https://www.clarity.ms/tag/zwg4y7mzdk"]')).toHaveAttribute('async', '');
  await expect(page.locator('.analytics-notice')).toHaveCount(0);
  await page.locator('#continue').click();
  await page.locator('input[value="employees-m365"]').check();
  expect(await calls()).toEqual([
    ['event', 'wizard_step_audience'],
    ['event', 'wizard_validation_audience'],
  ]);
  await answer(page, 'audience', ['employees-m365']);
  await answer(page, 'direction', ['employee']);
  await answer(page, 'job', ['knowledge', 'actions']);
  await expect(page.locator('h1')).toHaveAttribute('data-solution', 'cowork');
  await backTo(page, 'job');
  await page.goBack();
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'direction');
  await page.goForward();
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'job');
  await page.locator('[data-reset]').click();
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'audience');
  expect(await calls()).toEqual([
    ['event', 'wizard_step_audience'],
    ['event', 'wizard_validation_audience'],
    ['event', 'wizard_answer_audience_employees-m365'],
    ['event', 'wizard_step_direction'],
    ['event', 'wizard_answer_direction_employee'],
    ['event', 'wizard_step_job'],
    ['event', 'wizard_answer_job_actions_knowledge'],
    ['event', 'wizard_result_cowork'],
    ['event', 'wizard_back'],
    ['event', 'wizard_step_job'],
    ['event', 'wizard_step_direction'],
    ['event', 'wizard_step_job'],
    ['event', 'wizard_reset'],
    ['event', 'wizard_step_audience'],
  ]);
  expect(await page.context().cookies()).toEqual([]);
});

test('wizard remains usable when Clarity is blocked or absent', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://www.clarity.ms/tag/**', route => route.abort('blockedbyclient'));
  await journey(page, process('routine', 'customers-web'), 'microsoft');
  expect(await page.evaluate(() => (window.clarity?.q ?? []).map(args => Array.from(args)))).toEqual([
    ['event', 'wizard_step_audience'],
    ['event', 'wizard_answer_audience_customers-web'],
    ['event', 'wizard_step_complexity'],
    ['event', 'wizard_answer_complexity_routine'],
    ['event', 'wizard_result_microsoft'],
  ]);
  await page.evaluate(() => { delete window.clarity; });
  await backTo(page, 'complexity');
  await answer(page, 'complexity', ['complex']);
  await expect(page.locator('h1')).toHaveAttribute('data-solution', 'microsoft');
  await page.locator('[data-reset]').click();
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'audience');
  expect(errors).toEqual([]);
});

test('opening choices, validation, disabled voice and progress remain explicit', async ({ page }) => {
  await page.goto('');
  await expect(page).toHaveTitle('Who will use the agent, and where? | Agent platform guidance');
  await expect(page.locator('h1')).toHaveText('Who will use the agent, and where?');
  await expect(page.locator('.brand')).toHaveAccessibleName('Choose where to build your agent home');
  await expect(page.locator('.brand span')).toHaveText('Choose where to build your agent');
  await expect(page.locator('footer')).toHaveCount(0);
  await expect(page.locator('.guide-intro')).toContainText('This guided experience is a companion to the Microsoft Learn article');
  await expect(page.locator('.guide-intro a')).toHaveAttribute('href', 'https://learn.microsoft.com/en-us/agents/agentic-choice/');
  await expect(page.locator('input[name="audience"]')).toHaveCount(4);
  await expect(page.locator('input:checked')).toHaveCount(0);
  await expect(page.locator('[data-reset]')).toBeDisabled();
  await expect(page.locator('.question-position')).toHaveText('Question 1 of 3');
  await expect(page.locator('input[value="customers-voice"]')).toBeDisabled();
  await expect(page.locator('.unavailable-reason')).toHaveText('Not currently covered here. More guidance coming soon.');
  const disabledChoice = page.locator('.guide-choice:has(input:disabled)');
  const disabledBackground = await disabledChoice.evaluate(node => getComputedStyle(node).backgroundColor);
  const availableChoice = page.locator('.guide-choice:has(input:enabled)').first();
  await availableChoice.hover();
  expect(await availableChoice.evaluate(node => getComputedStyle(node).backgroundColor)).not.toBe(disabledBackground);
  await disabledChoice.hover();
  await expect(disabledChoice).toHaveCSS('background-color', disabledBackground);
  await page.locator('#continue').click();
  await expect(page.locator('#question-error')).toBeVisible();
  await expect(page.locator('input').first()).toBeFocused();
  await page.locator('input[value="customers-web"]').check();
  await expect(page.locator('.question-position')).toHaveText('Question 1 of 2');
  await page.locator('#continue').click();
  await expect(page.locator('.question-position')).toHaveText('Question 2 of 2');
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'complexity');
});

test('question help uses a keyboard-accessible plus/minus disclosure consistently', async ({ page }) => {
  await page.goto('');
  await answer(page, 'audience', ['employees-m365']);
  const help = page.locator('.help');
  const toggle = help.locator('summary');
  await expect(help.locator('p')).toBeHidden();
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(help.locator('p')).toBeVisible();
  await expect(help.locator('p')).toContainText('the organization defines the required steps, checks, and responsibilities ahead of time');
  await expect(help.locator('.help-toggle-vertical')).toHaveCSS('display', 'none');
  await page.keyboard.press('Enter');
  await expect(help.locator('p')).toBeHidden();
  await expect(help.locator('.help-toggle-vertical')).toHaveCSS('display', 'inline');
  await answer(page, 'direction', ['employee']);
  await toggle.click();
  await expect(help.locator('p')).toBeVisible();
  await expect(help.locator('.help-toggle-vertical')).toHaveCSS('display', 'none');
});

for (let mask = 1; mask < 8; mask++) {
  const jobs = ['knowledge', 'actions', 'complex'].filter((_, bit) => mask & (1 << bit));
  test(`employee jobs: ${jobs.join(' + ')}`, async ({ page }) => {
    const solution = mask === 1 ? 'chat' : 'cowork';
    await journey(page, employee(jobs), solution);
    await expect(page.locator('.it-support-note, .shared-it-support-note')).toHaveCount(0);
    const supportNote = page.locator('#primary-option [data-component="considerations"] li').filter({ hasText: /^Diagnostic telemetry/ });
    await expect(supportNote).toBeVisible();
    await expect(supportNote).toContainText("Diagnostic telemetry available to your organization is limited, which may affect IT's ability to investigate issues and provide ongoing support.");
    await expect(supportNote).toContainText('Consider Copilot Studio when more detailed diagnostics and IT-managed support are required.');
    const alternativeSupportNote = page.locator('#viable-options [data-component="considerations"] li').filter({ hasText: /^Diagnostic telemetry/ });
    if (solution === 'chat') {
      await expect(alternativeSupportNote).toBeVisible();
      await expect(alternativeSupportNote).toHaveText((await supportNote.textContent())!);
    } else await expect(alternativeSupportNote).toHaveCount(0);
    const chatAlternative = page.locator('#other-options li').filter({ hasText: /^Copilot Chat with connectors and plugins:/ });
    if (jobs.includes('complex') || solution === 'chat') {
      await expect(chatAlternative).toHaveCount(0);
    } else {
      await expect(chatAlternative).toBeVisible();
      await expect(chatAlternative).toContainText('approved knowledge and supported integrations directly in Chat');
      await expect(chatAlternative).toContainText('Standalone agents remain supported');
      await expect(chatAlternative).toContainText('clearly defined task scope and reusable instructions');
    }
    for (const [value, text] of [
      ['knowledge', 'Questions and guidance:'], ['actions', 'Business-system actions:'], ['complex', 'Cross-app and document work:'],
    ]) {
      if (jobs.includes(value)) await expect(page.locator('#fit-detail')).toContainText(text);
      else await expect(page.locator('#fit-detail')).not.toContainText(text);
    }
    if (solution === 'chat') {
      await expect(page.locator('#primary-title')).toHaveText('Copilot Chat with connectors and plugins');
      await expect(page.locator('.result-guidance')).toContainText('Start with Copilot Chat.');
      await expect(page.locator('.approach-overview')).toContainText('Copilot is replacing the Agents page with Plugins.');
      await expect(page.locator('.approach-overview')).toContainText('Plugins can include agents, skills, and connectors.');
      await expect(page.locator('.approach-overview')).toContainText('standalone agent experiences remain supported');
      await expect(page.locator('.result-options #viable-options h2')).toHaveText('Microsoft Copilot declarative agent');
      await expect(page.locator('#viable-options .result-lead')).toContainText('Use a standalone agent experience when you want a clearly defined task scope');
      await expect(page.locator('#viable-options [data-component="authoring"] dd')).toHaveText('Agent Builder');
      await expect(page.locator('#other-options')).toHaveCount(0);
    } else {
      await expect(page.locator('#primary-title')).toContainText('Cowork');
      await expect(page.locator('#primary-option [data-component="considerations"]')).toContainText('identity-based spending policies for users and groups');
      await expect(page.locator('#primary-option .solution-documentation a').filter({ hasText: 'Plugins naming and registry announcement' })).toHaveAttribute('href', 'https://techcommunity.microsoft.com/blog/microsoft-copilot-blog/introducing-the-plugin-registry---one-place-to-discover-and-govern-plugins-for-m/4559682');
      await expect(page.locator('.extension-conditional')).toHaveText('Developer (optional)');
      if (jobs.includes('actions')) {
        await expect(page.locator('.result-guidance')).toContainText('existing or custom plugins');
        await expect(page.locator('.coverage-fallback')).toContainText('custom');
      }
      if (jobs.includes('complex')) {
        await expect(page.locator('#viable-options')).toHaveCount(0);
        if (jobs.includes('actions')) await expect(page.locator('.coverage-fallback')).toContainText('does not automatically provide');
      } else {
        await expect(page.locator('#viable-options h2')).toHaveText('Microsoft Copilot declarative agent: pro-code authoring');
        await expect(page.locator('#viable-options .terminology-note')).toContainText('Declarative agents remain the conversational component');
        await expect(page.locator('.approach-overview')).toContainText('existing or custom integrations');
        const preferred = await page.locator('#primary-option').evaluate(node => getComputedStyle(node).borderTopColor);
        const alternative = await page.locator('#viable-options .recommendation-item').evaluate(node => getComputedStyle(node).borderTopColor);
        expect(preferred).not.toBe(alternative);
      }
    }
    for (const [value, text] of [
      ['knowledge', 'questions and guidance'], ['actions', 'business-system actions'], ['complex', 'cross-app and document work'],
    ]) if (jobs.includes(value)) await expect(page.locator('.answer-summary')).toContainText(text);
  });
}

for (const audience of ['employees-m365', 'employees-web', 'customers-web']) {
  for (const complexity of ['routine', 'complex']) {
    test(`process: ${audience} / ${complexity}`, async ({ page }) => {
      await journey(page, process(complexity, audience), 'microsoft');
      await expect(page.locator('[data-component="considerations"] li').filter({ hasText: /^Diagnostic telemetry/ })).toHaveCount(0);
      await expect(page.locator('#primary-option [data-component="configuration"] .extension-name')).toHaveText('Knowledge sources, skills, MCP servers, tools and workflows');
      await expect(page.locator('#primary-option [data-role="developer"]')).toHaveCount(0);
      const authoring = page.locator('#primary-option [data-component="authoring"] dd');
      await expect(authoring).toContainText('Author in Copilot Studio, or use Cowork and coding agents');
      await expect(authoring).toContainText('Copilot Studio MCP and/or the msagent CLI (preview), as supported by the host.');
      await expect(page.locator('#primary-option .solution-documentation a').filter({ hasText: 'Copilot Studio MCP for authoring and management' })).toHaveAttribute('href', 'https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/copilot-studio-mcp');
      await expect(page.locator('#primary-option .solution-documentation a').filter({ hasText: 'Copilot Studio msagent CLI (preview)' })).toHaveAttribute('href', 'https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/agents/cli/');
      await expect(page.locator('#primary-option .solution-documentation a').filter({ hasText: 'Use msagent with coding agents' })).toHaveAttribute('href', 'https://github.com/microsoft/AgentHosting.Cli/blob/main/docs/Using%20msagents%20CLI%20with%20GitHub%20Copilot.md');
      await expect(page.locator('#primary-option [data-component="considerations"]')).toContainText('does not support voice');
      await expect(page.locator('#primary-option [data-component="considerations"]')).toContainText('Live-agent handoff is not currently supported');
      await expect(page.locator('#primary-option .extension-documentation-note')).toHaveCount(0);
      await expect(page.locator('#primary-option [data-component="considerations"]')).toContainText('Authoring, testing, evaluations, and runtime activity consume Copilot Credits');
      await expect(page.locator('#primary-option [data-component="considerations"]')).toContainText('not included in a Microsoft 365 Copilot user license');
      await expect(page.locator('#primary-option [data-component="considerations"]')).toContainText('resource-based spending policies');
      await expect(page.locator('#primary-option')).not.toContainText('Custom handover pattern coming soon.');
      await expect(page.locator('main > .result-authentication, #viable-options .result-authentication')).toHaveCount(0);
      if (audience === 'employees-web') {
        await expect(page.locator('#primary-option .result-authentication')).toHaveText('Internal website or custom app authentication: Microsoft Entra ID.');
      } else if (audience === 'customers-web') {
        await expect(page.locator('#primary-option .result-authentication')).toHaveText('Website or custom app authentication: anonymous access or Microsoft Entra ID.');
      } else await expect(page.locator('.result-authentication')).toHaveCount(0);
      if (complexity === 'routine') {
        await expect(page.locator('#viable-options h2')).toContainText('Standard harness');
        await expect(page.locator('[data-consideration="existing-standard"]')).toHaveCount(1);
        await expect(page.locator('.existing-agent-guidance')).toHaveText('Recommended only for extending an existing agent that is working well and still meets requirements.');
        await expect(page.locator('.option-note')).toContainText('This guidance prefers upgrading');
        await expect(page.locator('#viable-options [data-role="developer"]')).toHaveCount(0);
        await expect(page.locator('#viable-options [data-component="considerations"]')).toContainText('Billing starts after publication.');
        await expect(page.locator('#viable-options [data-component="configuration"] .extension-name')).toHaveText('Knowledge, topics and tools');
        await expect(page.locator('.approach-overview')).toHaveCount(0);
        await expect(page.locator('#primary-option .documentation-links a').first()).toHaveAttribute('href', /agents-experience\/overview$/);
        await expect(page.locator('#viable-options .documentation-links a').first()).toHaveAttribute('href', /fundamentals-get-started$/);
      } else await expect(page.locator('#viable-options')).toHaveCount(0);
    });
  }
}

test('legacy extensibility links return to the assessment or current result', async ({ page }) => {
  await page.goto('#extensions');
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'audience');
  await journey(page, process('routine', 'customers-web'), 'microsoft');
  await page.evaluate(() => { location.hash = 'extensions'; });
  await expect(page).toHaveURL(/#recommendation$/);
  await expect(page.locator('#primary-option [data-component="extensibility"] dt')).toHaveText('Extensibility options');
  await expect(page.locator('#viable-options [data-component="extensibility"] dt')).toHaveText('Extensibility options');
});

test('wizard Back and browser history move consistently without restoring cleared answers', async ({ page }) => {
  await journey(page, employee(['knowledge', 'actions']), 'cowork');
  await backTo(page, 'job');
  await backTo(page, 'direction');
  await page.goBack();
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'audience');
  await page.goForward();
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'direction');
  await page.goForward();
  await expect(page.locator('input[value="actions"]')).toBeChecked();
  await page.goForward();
  await expect(page.locator('h1')).toHaveAttribute('data-solution', 'cowork');
  await backTo(page, 'direction');
  await answer(page, 'direction', ['organization']);
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'complexity');
  await expect(page.locator('input:checked')).toHaveCount(0);
  await backTo(page, 'direction');
  await answer(page, 'direction', ['employee']);
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'job');
  await expect(page.locator('input:checked')).toHaveCount(0);
});

test('reset and removed comparison routes never resurrect an assessment', async ({ page }) => {
  await journey(page, process('routine', 'customers-web'), 'microsoft');
  await page.evaluate(() => { location.hash = 'compare'; });
  await expect(page).toHaveURL(/#recommendation$/);
  await page.locator('[data-reset]').click();
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'audience');
  await expect(page.locator('[data-reset]')).toBeDisabled();
  await page.goBack();
  await expect(page.locator('input:checked')).toHaveCount(0);
  await page.goto('#compare');
  await page.reload();
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'audience');
});

test('feedback links identify their scope and preserve current normalized selections in a new tab', async ({ page }) => {
  await page.goto('');
  const general = page.getByRole('link', { name: 'Submit feedback', exact: true });
  const generalUrl = new URL((await general.getAttribute('href'))!);
  expect(generalUrl.searchParams.get('template')).toBe('general-feedback.yml');
  expect(generalUrl.searchParams.has('context')).toBe(false);
  await expect(general).toHaveAttribute('target', '_blank');
  await expect(page.locator('.header-feedback')).toHaveText('Submit feedback');
  await answer(page, 'audience', ['employees-m365']);
  await answer(page, 'direction', ['employee']);
  await page.locator('input[value="knowledge"]').check();
  await page.locator('input[value="actions"]').check();
  const step = new URL((await page.locator('#context-feedback-link').getAttribute('href'))!);
  expect(step.searchParams.get('step')).toBe('What does the agent need to do?');
  expect(step.searchParams.get('context')).toContain('Answer questions or provide guidance; Take action in business systems');
  await expect(page.locator('.context-feedback')).toHaveText('Submit feedback on this question');
  await expect(page.locator('#context-feedback-link')).toHaveAttribute('target', '_blank');
  await expect(page.locator('#context-feedback-link')).toHaveAttribute('rel', 'noopener noreferrer');
  await page.locator('#continue').click();
  await expect(page.locator('.context-feedback')).toHaveText('Submit feedback on this recommendation');
  const result = new URL((await page.locator('#context-feedback-link').getAttribute('href'))!);
  expect(result.searchParams.get('step')).toBe('Recommendation');
  expect(result.searchParams.get('context')).toContain('Preferred starting point: Cowork');
  await backTo(page, 'direction');
  await answer(page, 'direction', ['organization']);
  const changed = new URL((await page.locator('#context-feedback-link').getAttribute('href'))!);
  expect(changed.searchParams.get('context')).not.toContain('Take action in business systems');
});

test('system theme follows preference changes and the icon supports keyboard switching', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#theme')).toHaveText('');
  await expect(page.locator('#theme')).toHaveAttribute('aria-label', 'Switch to light theme');
  await expect(page.locator('#theme svg')).toHaveAttribute('aria-hidden', 'true');
  await page.locator('input[value="employees-web"]').check();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('input[value="employees-web"]')).toBeChecked();
  await page.locator('#theme').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('layout stays stable between questions and results and keyboard controls remain usable', async ({ page }, info) => {
  await page.goto('');
  const frame = async () => page.locator('main').evaluate(node => {
    const bounds = node.getBoundingClientRect();
    const controls = node.querySelector('.journey-controls')!.getBoundingClientRect();
    return { x: bounds.x, width: bounds.width, controlsX: controls.x, controlsRight: controls.right };
  });
  const initial = await frame();
  for (const value of ['employees-m365', 'employee', 'actions']) {
    await page.locator(`input[value="${value}"]`).focus();
    await page.keyboard.press('Space');
    await page.locator('#continue').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('h1')).toBeFocused();
  }
  expect(await frame()).toEqual(initial);
  await page.locator('#context-feedback-link').focus();
  await expect(page.locator('#context-feedback-link')).toBeFocused();
  await expect(page.locator('.answer-summary')).toBeVisible();
  await page.screenshot({ path: info.outputPath('reviewed-result.png'), fullPage: true });
  await backTo(page, 'job');
  expect(await frame()).toEqual(initial);
  for (const control of await page.locator('.back-control, .reset-button, #theme').all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

test('project-base assets, internal links, and legacy comparison redirect resolve locally', async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.goto('');
  const expected = new URL(baseURL!).pathname;
  const assets = await page.locator('link[rel="stylesheet"], script[src], link[rel="icon"]').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('href') ?? node.getAttribute('src') ?? '')
      .filter(asset => new URL(asset, location.href).origin === location.origin));
  for (const asset of assets) expect(new URL(asset, baseURL!).pathname.startsWith(expected)).toBe(true);
  await expect(page.getByRole('link', { name: 'Scope', exact: true })).toHaveCount(0);
  await page.goto('#scope');
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'audience');
  await expect(page).toHaveURL(/#guide\/audience$/);
  await page.goto(new URL('compare/', baseURL!).href);
  await expect(page.locator('#guide-form')).toHaveAttribute('data-question', 'audience');
  expect(new URL(page.url()).pathname).toBe(expected);
  expect(errors).toEqual([]);
});

test('static documentation remains available without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await expect(page.locator('#page-title')).toHaveText('Agent platform selection for Microsoft 365 and Copilot Studio');
  await expect(page.locator('.reference-intro a')).toHaveAttribute('href', 'https://learn.microsoft.com/en-us/agents/agentic-choice/');
  await expect(page.locator('#no-script-message')).toBeVisible();
  expect(await page.locator('#no-script-message').evaluate(node => node.textContent)).toContain('interactive assessment requires JavaScript');
  await expect(page.locator('[aria-label="Platform documentation"] a')).toHaveCount(5);
  await expect(page.locator('#theme')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Submit feedback', exact: true })).toHaveAttribute('target', '_blank');
  await context.close();
});
