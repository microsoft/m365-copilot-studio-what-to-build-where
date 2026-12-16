import { has, employee, m365Experience, organization, studioAudience, documentation, experienceTitles, coworkAuthoring, microsoftAuthoring, declarativeAgentTerminology, copilotChatGuidance, copilotChatAlternative, itSupportNote, customExtensibility, type Answers, type Recommendation } from '../data/guidance';
import { getFlow } from './flow';
export function recommend(input: Answers): Recommendation {
  const { answers, missing } = getFlow(input);
  if (missing.length) throw new Error('Cannot recommend before all relevant questions have answers.');
  const r: Recommendation = {
    id: 'review', status: 'recommended', title: '', introduction: '',
    reasons: [], alternatives: [], excluded: [],
    options: [], authoringExperience: '', extendedBy: [], documentation: [], considerations: [],
  };
  if (employee(answers) && m365Experience(answers)) {
    const actions = has(answers, 'job', 'actions');
    const complex = has(answers, 'job', 'complex');
    if (actions && !complex) r.alternatives.push(copilotChatAlternative);
    if (has(answers, 'job', 'knowledge')) {
      r.reasons.push('Questions and guidance: answer policy or process questions using the approved organizational knowledge sources, and confirm access to that content.');
    }
    if (actions) {
      r.reasons.push('Business-system actions: retrieving or changing live records needs supported integrations, permissions and coverage of each required operation.');
    }
    if (complex) {
      r.reasons.push('Cross-app and document work: Cowork coordinates information gathering, document comparison and content creation across apps. Validate the required sources and outputs.');
    }
    if (complex || actions) {
      r.id = 'cowork';
      r.title = 'Cowork';
      r.authoringExperience = coworkAuthoring;
      r.documentation = [documentation.cowork, documentation.coworkDevelopment, documentation.pluginRegistry, documentation.coworkAdministration, documentation.coworkLicensing];
      r.considerations = [
        'The employee directs the task and sequence of work. Use an organization-designed agent when prescribed steps and controls are required.',
        'Review outputs and completed actions before relying on them.',
        'Confirm support for each capability and publishing route. Connected services may need separate sign-in or consent; assign owners for shared instructions, connections and updates.',
        "Govern scheduled and event-driven tasks, which run with their creator's permissions.",
        'Cowork uses usage-based Copilot Credits with identity-based spending policies for users and groups. Confirm billing, limits, and alerts before use.',
        itSupportNote,
      ];
      r.extensibilityOptions = [
        { id: 'packages', name: 'Custom plugin packages', description: 'Use Work IQ Dev Tools (preview) when a developer-managed package is required. The solution team owns any custom service code and its lifecycle.', documentation: [documentation.coworkDevelopment, documentation.wiqd] },
      ];
      r.extendedBy.push({
        name: actions ? 'Existing or custom plugins and integrations' : 'Optional skills, plugins, and connectors',
        implementation: 'unconfirmed',
        developerCondition: 'unsupported-operation',
      });
      r.introduction = complex
        ? 'Ready-made experience for employee-directed, cross-app work.'
        : 'Use existing or custom plugins for the required business operations.';
      r.reasons.push(complex
        ? 'The task requires coordinated reasoning, tool use, and work across Microsoft 365 apps and documents.'
        : 'Cowork can perform employee-directed business actions through supported plugins and integrations, which may be reused or developed for the task.');
      if (actions) {
        r.guidance = 'Cowork is the preferred starting point for this employee-guided task. Validate the required knowledge and integrations, using existing or custom plugins.';
        r.coverageFallback = complex
          ? "If coverage is incomplete, assess custom Cowork plugins or integrations and validate the combined task. A dedicated Copilot agent does not automatically provide Cowork's cross-app capabilities."
          : 'If coverage is incomplete, assess custom plugins or integrations for Cowork. Compare the dedicated-agent approach based on the experience you need, not existing plugin availability alone.';
        r.status = 'review';
        r.reasons.push('Confirm each required operation through an existing or custom Cowork integration. Missing integrations or business logic may require developer work without changing the Cowork experience.');
      }
      r.reasons.push('Admins deploy and govern plugins. Makers can configure skills in Cowork Customize, and users connect services through Sources & Skills. Customer-developed code is not required to adopt existing plugins. Work IQ Dev Tools (preview) is optional for custom plugin packages; connector/service code may require developers.');
      if (complex) {
        r.excluded.push('Agent Builder alone does not provide the selected complex cross-app execution experience.');
        r.excluded.push('Work IQ Dev Tools (preview) authors supported agent/plugin packages; the tooling alone does not supply the Cowork execution experience.');
      } else {
        r.options = [{
          title: `${experienceTitles.copilot}: pro-code authoring`,
          description: 'Build a task-specific assistant that users invoke in Microsoft 365 Copilot, with reusable instructions, curated knowledge and custom actions.',
          terminology: declarativeAgentTerminology,
          authoringExperience: 'Work IQ Dev Tools (preview)',
          extendedBy: [{
            name: 'API/MCP actions',
            implementation: 'developer',
          }],
          documentation: [documentation.plugins, documentation.declarativeAgents, documentation.pluginRegistry, documentation.actions, documentation.wiqd, documentation.copilotAdministration, documentation.copilotLicensing],
          considerations: [
            "The employee still directs the wider process. Microsoft 365 Copilot provides the agent's models and orchestration.",
            'Confirm host, capability and preview restrictions for Work IQ Dev Tools. Hosted-runtime visibility is limited to supported diagnostics and reports.',
            'Your team owns API/MCP hosting, identity, permissions, support and instrumentation. Keep deterministic business logic in those services.',
          ],
          extensibilityOptions: [
            { id: 'actions', name: 'Custom service implementations', description: 'Develop and operate the APIs or MCP services the agent calls for integrations, AI-service calls, or business logic. Microsoft 365 Copilot continues to provide the managed models and conversation orchestration.', documentation: [documentation.actions, documentation.wiqd] },
          ],
        }];
      }
    } else {
      r.id = 'chat';
      r.title = copilotChatGuidance.title;
      r.authoringExperience = 'Copilot Chat with approved connectors and plugins';
      r.extendedBy.push({ name: 'Approved knowledge, connectors and plugins', implementation: 'configuration' });
      r.documentation = [documentation.chat, documentation.plugins, documentation.pluginRegistry, documentation.copilotAdministration, documentation.copilotLicensing];
      r.terminology = declarativeAgentTerminology;
      r.considerations = [
        'The employee directs the task. Confirm that approved knowledge and plugins support the required work.',
        'Confirm access, permissions and availability for each connector or plugin. Installing a plugin does not grant access to its connected services.',
        'Review responses against the approved sources before relying on them.',
        itSupportNote,
      ];
      r.extensibilityOptions = [
        { id: 'packages', name: 'Custom plugin packages', description: 'Use Work IQ Dev Tools (preview) for developer-managed plugins and custom API or MCP services when approved plugins do not cover the task. Your team owns any custom service code and its lifecycle.', documentation: [documentation.actions, documentation.wiqd] },
      ];
      r.introduction = copilotChatGuidance.description;
      r.guidance = `Start with Copilot Chat. ${copilotChatGuidance.standalone}`;
      r.options = [{
        title: experienceTitles.copilot,
        description: 'Use a standalone agent experience when you want a clearly defined task scope, reusable instructions, and selected knowledge sources. Create and configure it in Agent Builder.',
        authoringExperience: 'Agent Builder',
        extendedBy: [{ name: 'Knowledge sources and optional skills', implementation: 'configuration' }],
        documentation: [documentation.builder, documentation.declarativeAgents, documentation.plugins, documentation.pluginRegistry, documentation.copilotAdministration, documentation.builderLicensing],
        considerations: [
          'The employee still directs the wider process; configuring an agent does not define an end-to-end business process.',
          'Agent Builder has more limited integrations and lifecycle management than pro-code or Copilot Studio routes. It does not author custom external-service actions.',
          'Confirm host, sharing and data-access support. Plugin availability does not grant access to knowledge or connected services.',
          itSupportNote,
        ],
        extensibilityOptions: [
          { id: 'packages', name: 'Developer-managed agent or plugin packages', description: 'Use Work IQ Dev Tools (preview) for supported developer-authored packages, custom service integrations, and source-controlled releases. Agent Builder does not author custom external-service actions; native knowledge and supported skills remain part of building and configuring the agent.', documentation: [documentation.actions, documentation.wiqd] },
        ],
      }];
      r.reasons.push('Employees need answers or guidance from approved content. Start directly in Copilot Chat, or use a standalone agent for a clearly scoped experience. You have not selected business-system actions or complex cross-app execution.');
    }
    if (actions) r.excluded.push('Agent Builder does not author custom external-service actions. A knowledge-only Agent Builder solution does not meet the selected business-system action requirement.');
  } else {
    const complex = has(answers, 'complexity', 'complex') || has(answers, 'job', 'complex');
    r.id = 'microsoft';
    r.title = experienceTitles.microsoft;
    r.authoringExperience = microsoftAuthoring;
    r.documentation = [documentation.microsoftHarness, documentation.studioAuthoring, documentation.studioAuthoringMcp, documentation.studioCli, documentation.studioCodingAgents, documentation.studioAdministration, documentation.microsoftLicensing];
    if (has(answers, 'audience', 'customers-web')) r.authentication = 'Website or custom app authentication: anonymous access or Microsoft Entra ID.';
    if (has(answers, 'audience', 'employees-web')) r.authentication = 'Internal website or custom app authentication: Microsoft Entra ID.';
    r.extensibilityOptions = customExtensibility('microsoft');
    r.considerations = [
      'Authoring, testing, evaluations, and runtime activity consume Copilot Credits and are not included in a Microsoft 365 Copilot user license.',
      'Confirm funding and resource-based spending policies for your agents or environments before development. Pilot consumption rather than assuming a fixed cost comparison with Standard.',
      'Confirm the required publishing channels. The Microsoft Copilot harness does not support voice. Live-agent handoff is not currently supported by this harness.',
    ];
    r.introduction = !complex
      ? 'The preferred approach for question answering and defined business actions.'
      : organization(answers)
        ? 'A managed runtime for organization-designed conversational processes.'
        : 'A managed agent for the selected audience and channels.';
    if (organization(answers) || studioAudience(answers)) {
      r.extendedBy.push({ name: 'Knowledge sources, skills, MCP servers, tools and workflows', implementation: 'configuration' });
    } else if (!has(answers, 'job', 'actions')) {
      r.extendedBy.push({ name: 'Knowledge sources and optional tools', implementation: 'configuration' });
    }
    if (has(answers, 'job', 'actions')) {
      r.extendedBy.push({
        name: 'Business-system connectors or tools',
        implementation: 'unconfirmed',
      });
      r.reasons.push('The process also requires business-system operations; the integrations and permissions are separate feasibility checks.');
    }
    r.reasons.push(complex
      ? 'The process requires complex reasoning, iterative planning, and coordinated work across tools and documents.'
      : 'The use case requires question answering or defined business actions. The Microsoft Copilot harness remains the preferred managed approach.');
    if (m365Experience(answers)) {
      r.reasons.push('The organization defines the process. Design and evaluate the required checks and approvals in the agent; the harness choice alone does not enforce them.');
    } else {
      r.reasons.push('The same agent must serve the selected website or custom app experience. Validate publishing, sign-in and access for each required destination.');
    }
    if (!m365Experience(answers)) {
      r.excluded.push('Microsoft 365-only experiences do not meet the selected audience and channel requirements.');
    }
    r.status = 'review';
    if (!complex) {
      r.options.push({
        title: experienceTitles.standard,
        description: 'Recommended only for extending an existing agent that is working well and still meets requirements.',
        note: 'This guidance prefers upgrading to the Microsoft Copilot harness. Standard remains supported and maintained. Forward-looking capability and model investment focuses mainly on newer harnesses.',
        consideration: 'existing-standard',
        authoringExperience: 'Copilot Studio',
        extendedBy: [{ name: 'Knowledge, topics and tools', implementation: 'configuration' }],
        extensibilityOptions: customExtensibility('standard'),
        documentation: [documentation.standardHarness, documentation.studioAdministration, documentation.standardLicensing, documentation.upgrade],
        considerations: [
          'Standard uses a chat-model and topic-based architecture rather than the newer reasoning-loop architecture.',
          'Billing starts after publication. Confirm licensing and resource-based spending policies for supported agents or environments.',
          'Preserve existing functionality and run automated evaluations when models or agent behavior change.',
        ],
      });
    }
  }
  return r;
}
