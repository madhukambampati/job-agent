import { matchesJob, roleOptions, skillMentions } from './jobs.mjs';

// Core question, scenario and an illustrative response opening for each
// Jobs role. Examples use hypothetical actions and never enter a draft.
const topics = {
  general:[
    'How do you decide which work to tackle first when two deadlines conflict?',
    'You inherit a project with no handover. What would you do in the first week?',
    'I’d check which deadline has a real dependency, then agree on a sequence with the people waiting for my work.',
  ],
  qa:[
    'How would you divide checkout tests between the API and the user interface?',
    'A test passes locally and fails intermittently in CI. How would you investigate before release?',
    'I’d check pricing rules through the API and keep a browser test for the path from cart to order confirmation.',
  ],
  devops:[
    'Which signals would make you stop a gradual software rollout?',
    'Customer requests slow down after deployment, but the error rate is flat. How would you decide whether to roll back?',
    'I’d compare latency and failed transactions for the new version with an unchanged group before expanding the rollout.',
  ],
  cloud:[
    'How would you choose a recovery plan for a service with a limited budget?',
    'Storage costs double while customer demand stays flat. Where would you look first?',
    'I’d ask how much downtime and lost work the business can tolerate, then test a restore against those limits.',
  ],
  network:[
    'How would you explain the difference between latency and packet loss to a colleague?',
    'A video call breaks up at one branch during busy hours. What evidence would you collect?',
    'Latency is how long a message takes to arrive. Packet loss means some parts never arrive at all.',
  ],
  cybersecurity:[
    'How would you explain least privilege to a manager approving access for a new hire?',
    'A colleague reports an unexpected account alert. How would you document and escalate the concern?',
    'I’d list the tasks the new hire needs to complete, match access to those tasks and agree when to review it.',
  ],
  rpa:[
    'How do you decide which parts of a manual workflow are suitable for automation?',
    'An invoice format changes and a bot starts rejecting valid items. How would you handle the backlog?',
    'I’d separate repeatable rules from judgment calls and measure how often a person has to resolve an exception.',
  ],
  inference:[
    'How would you compare throughput and response time for a model serving workload?',
    'A model update costs less per request but slows the first response. How would you evaluate that tradeoff?',
    'I’d replay a representative request mix and compare responses per second alongside how long the slowest users wait.',
  ],
  'forward-deployed':[
    'How would you turn an ambiguous customer request into a testable pilot?',
    'A client needs a custom feature by Friday. How would you decide what to deliver?',
    'I’d observe one real workflow, agree on a measurable outcome with its owner and test the smallest useful change.',
  ],
  'business-analyst':[
    'How do you translate a policy into acceptance criteria?',
    'Two departments disagree about what counts as an active account. How would you resolve the definition?',
    'I’d walk through one qualifying case, one exclusion and a boundary case with the policy owner.',
  ],
  software:[
    'How would you design a service to handle a repeated order request safely?',
    'A new release doubles page load times on mobile. What would you measure first?',
    'I’d give each order a stable request identifier and test what happens if the client retries before the first response arrives.',
  ],
  data:[
    'How would you design a data pipeline that can safely reprocess a day of records?',
    'A dashboard shows twice the usual number of orders. How would you trace the discrepancy?',
    'I’d define what makes a record unique and compare counts and totals after running the same input twice.',
  ],
  ai:[
    'How would you check whether a model works well for smaller groups of users?',
    'Offline accuracy improves, but more customers request corrections. What would you examine?',
    'I’d compare errors by group and review whether the evaluation data represents the intended use.',
  ],
  project:[
    'How do you find the tasks that determine a project’s finish date?',
    'A supplier misses a milestone. How would you revise the plan and update stakeholders?',
    'I’d map each dependency and identify tasks that cannot slip without moving the final delivery date.',
  ],
  product:[
    'How would you define success for a new onboarding flow?',
    'Signups increase but fewer users return the next week. How would you investigate?',
    'I’d measure whether people finish their first meaningful task and check if that predicts a return visit.',
  ],
  design:[
    'How would you test whether a new navigation structure makes sense?',
    'A design tests well on desktop but poorly with mobile screen readers. How would you revise it?',
    'I’d give participants a realistic task without naming the menu item and watch where they look first.',
  ],
  support:[
    'How do you confirm that a customer’s issue has been resolved?',
    'An upset customer has had to explain the same problem three times. How would you take over?',
    'I’d ask the customer to retry the original task and agree on a follow-up time if they cannot test it yet.',
  ],
  sales:[
    'How do you decide whether a prospective customer is a good fit?',
    'A buyer asks for a discount before discussing the product. What would you ask next?',
    'I’d ask what problem the buyer needs to solve, what a good outcome looks like and who approves a change.',
  ],
  marketing:[
    'How would you tell whether a campaign generated additional sales?',
    'Clicks increase and qualified leads decline. How would you change the next campaign?',
    'I’d compare sales with a similar audience that did not see the campaign and check for other changes during that period.',
  ],
  hr:[
    'How would you build a consistent interview rubric for a new role?',
    'Two interviewers give opposite recommendations. How would you lead the debrief?',
    'I’d select job-related criteria with the hiring team and write examples of evidence for each rating.',
  ],
  finance:[
    'How would you explain a gap between forecast and actual expenses?',
    'Two reports disagree just before close. How would you reconcile them and communicate the risk?',
    'I’d check that both reports cover the same period, then separate changes in price from changes in volume.',
  ],
  healthcare:[
    'How would you make sure important information survives a shift handover?',
    'Two colleagues have different understandings of a care plan. How would you clarify responsibilities while protecting confidentiality?',
    'I’d follow the team’s handover protocol and confirm who owns each outstanding action.',
  ],
  retail:[
    'How would you investigate a mismatch between shelf stock and inventory records?',
    'A queue builds while a customer needs a detailed product comparison. How would you support both?',
    'I’d verify the item code and physical count, then check recent receipts and returns with the shift lead.',
  ],
};

export const practiceRoles = [['general','General professional roles'], ...roleOptions];
export const practiceLevels = [['entry','Entry level'],['experienced','Experienced'],['leadership','Senior & leadership']];
export const star = [
  ['Situation','What was happening? Keep names and sensitive details out.'],
  ['Task','What were you responsible for?'],
  ['Action','What did you personally do, and why?'],
  ['Result','What changed? Use figures only if you can verify them.'],
];
export const checklist = [
  'Confirm the time zone and meeting link or address.',
  'Review the employer’s priorities and the role.',
  'Choose two real examples you can explain.',
  'Prepare a question for the interviewer.',
  'Test your setup or plan the journey.',
];
const line = (value, limit=240) => typeof value==='string'
  ? value.slice(0,limit).replace(/[\p{C}\s]+/gu,' ').trim() : '';

// Pick only public job fields. Never bring a reviewed pack, contact data,
// interview date, tracker notes or private application answers into practice.
export function practiceJobs(saved, recent, tracker) {
  const choices=[];
  for (const [group,list] of [['Saved',saved],['Recently viewed',recent],['Tracker',tracker]]) {
    if (!Array.isArray(list)) continue;
    for (const item of list.slice(0,3000)) {
      const title=line(item?.title), company=line(item?.company);
      if (!title || !company) continue;
      choices.push({group,title,company,description:group==='Tracker' ? '' : line(item.description,12000)});
    }
  }
  return choices;
}

export function interviewRole(title) {
  return roleOptions.find(([role])=>matchesJob({title:line(title)},{role}))?.[0] ?? 'general';
}

export function questions(role,level,job) {
  const [technical,scenario,example] = Object.hasOwn(topics,role) ? topics[role] : topics.general;
  const title=line(job?.title),company=line(job?.company);
  const field=roleOptions.find(([id])=>id===role)?.[1];
  const context=(title ? 'the '+title+' role' : field ? 'a role in '+field : 'this position')
    +(company ? ' at '+company : '');
  // A recognized skill can shape a question. Never copy free-form employer
  // instructions into the prompt or treat a requirement as experience.
  const skill=skillMentions(line(job?.description,12000))[0]?.skill;
  const fit=skill ? 'The description for '+context+' mentions '+skill+'. How would you approach work involving it?'
    : 'What interests you about '+context+', and what would you like to learn in your first month?';
  const behavioral=level==='entry' ? 'Tell me about a time you learned a new skill to finish a project at school, work or in the community.'
    : level==='leadership' ? 'Tell me about a time your team disagreed on a high-impact decision. How did you lead the discussion?'
    : 'Tell me about a time you challenged an assumption that was causing problems for your team.';
  return [
    {type:'Role fit',text:fit,hint:'Connect one genuine example to the position. If a skill is new to you, explain how you would learn it.'},
    {type:'Role skills',text:technical,hint:'Explain one decision and the evidence you would use to check it.',example},
    {type:'Scenario',text:scenario,hint:'Start with a clarifying question. Describe your first action, who you would involve and how you would check the outcome.'},
    {type:'Behavioral',text:behavioral,hint:'Use the STAR structure to separate your own actions from the team’s work.',star:true},
    {type:'Salary discussion',text:'What compensation would you consider for '+context+'? How would you respond to a lower offer?',
      hint:'Clarify currency, pay period and benefits. Decide what you would trade for flexibility.',
      example:'Could you share the budgeted range for the role and how the team weighs base pay and benefits?'},
  ];
}

export const messageKinds = ['Interview thank-you','Application follow-up','Interview follow-up','Salary negotiation'];
export function followUp(kind,job,recipient,sender,detail) {
  const role=line(job?.title) || '[job title]', employer=line(job?.company) || '[company]';
  const subject=role+' at '+employer;
  const extra=line(detail,500);
  const body=kind===messageKinds[1]
    ? 'I’m following up on my application for the '+role+' position at '+employer+'. Could you share an update on the hiring timeline?'
    : kind===messageKinds[2]
      ? 'Thank you again for discussing the '+role+' position at '+employer+'. I’m checking in about the next steps. Is there any other information I can provide?'
      : kind===messageKinds[3]
        ? 'Thank you for the offer for the '+role+' position at '+employer+'. Could we discuss flexibility in the compensation package before I make a decision?'
        : 'Thank you for taking the time to discuss the '+role+' position at '+employer+'. I appreciate the chance to learn about your team.';
  return [subject, 'Hello '+(line(recipient,80)||'[name]')+',',body,extra,
    'Best regards,\n'+(line(sender,80)||'[your name]')].filter(Boolean).join('\n\n');
}
