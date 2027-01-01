import { canonicalSkill, hasTerm, matchesJob } from './jobs.mjs';

// These are prospective approaches and interview questions. Never assert a
// duty, achievement, metric, employer practice or credential from a template.
const plans = [
  ['qa', 'where better test coverage would make the biggest difference to your users',
    'I’d ask a developer and a colleague in support to show me a problem that was hard to reproduce. I’d compare the steps they took, look for the first point where the results differed, and turn the smallest repeatable example into a check that both could use.'],
  ['devops', 'how your team balances delivery speed and service reliability',
    'I’d follow a change from review through deployment and look for the point where a problem becomes hard to reverse. I’d ask the people who respond to incidents what information they need in those first few minutes and where a clearer signal could save them time.'],
  ['cloud', 'which reliability and cost decisions are most important for your infrastructure',
    'I’d take one service and trace its dependencies, how demand varies and where costs accrue. Before proposing a change, I’d check what an interruption would mean for users and how the team would restore service if the change behaved differently under load.'],
  ['network', 'how you plan network changes while maintaining availability',
    'I’d trace the path of a request across the network with someone who supports it. I’d want to understand the dependencies along that path, what a normal day looks like and how to verify service from the perspective of someone using it after a change.'],
  ['cybersecurity', 'how your team decides which risks need attention first',
    'I’d ask which systems people rely on most and what a disruption would mean for them. I’d then review an example with the people responsible for responding, paying close attention to how quickly they can assess the impact and decide who needs to act.'],
  ['rpa', 'which processes your team sees as the strongest candidates for automation',
    'I’d sit with a colleague who handles the process and follow a typical request from start to finish. Then I’d ask to see an exception. The differences would help me identify where a rule is dependable and where a person still needs to make a decision.'],
  ['inference', 'how your team weighs latency and cost against the quality of a response',
    'I’d want to see representative requests and how the service behaves as demand changes. I’d compare a proposed change against the current approach on the same inputs, including unusual requests, and review both the slowest responses and the usefulness of the output.'],
  ['forward-deployed', 'how customer feedback shapes your engineering priorities',
    'I’d follow a customer through a task they find difficult and ask what they do when the usual path breaks down. I’d use those details to propose a small change we could try together and check whether it made the next attempt easier.'],
  ['business-analyst', 'how your team translates a request into a decision everyone can act on',
    'I’d ask the people who request a change and the people who carry it out to walk me through the same example. Where their accounts differ, I’d clarify the business rule and write down what each person expects to happen in an unusual case.'],
  ['data', 'which decisions your team would like better data to inform',
    'I’d begin with a decision someone has to make regularly and trace the figures they use back to the source. I’d look for changes in definitions, late records and other reasons two reasonable reports might disagree, then check the interpretation with the people using the numbers.'],
  ['ai', 'how your team evaluates whether a model meets a particular user need',
    'I’d collect a small set of representative cases with the people who use the output. Alongside a typical example, I’d include cases where a wrong answer carries a high cost and ask how the user could recognize and correct a mistake.'],
  ['software', 'which parts of the product you most want to make easier to use',
    'I’d follow one customer task through the product and read the code behind it alongside a recent change. That would help me see where to make a small improvement, how to verify the behavior and which other parts of the product might be affected.'],
  ['project', 'how your team resolves competing deadlines',
    'I’d ask each person responsible for a milestone what they need from the rest of the team and when they need it. I’d compare those answers with the plan and bring any conflicting commitments to the people who can decide what should change.'],
  ['product', 'how your team weighs requests from different customer groups',
    'I’d begin with a customer problem and ask what people do today to work around it. I’d compare several accounts of the same problem and agree on a change in customer behavior that would tell us whether a proposed solution helped.'],
  ['design', 'how user research informs your design decisions',
    'I’d watch someone try to complete an important task and note where the design makes them pause or retrace a step. I’d sketch a simpler path and ask another person to try it without coaching so we could see where the design still needs work.'],
  ['support', 'how your team identifies recurring customer issues',
    'I’d follow a customer question from the first message to the final reply. I’d look for details the customer had to repeat and places where we could make the next step clearer, especially when another person needs to take over the case.'],
  ['sales', 'how your team builds relationships with prospective customers',
    'I’d ask a prospective customer what prompted them to consider a change and what would make that change worthwhile. Before recommending a next step, I’d check that I understood the problem, who it affects and what might prevent the customer from acting.'],
  ['marketing', 'how your team decides whether a campaign has reached the right audience',
    'I’d start with a question a prospective customer is trying to answer. I’d compare the language they use with the message we offer and propose a small test to see whether a clearer explanation helps more people take the next step.'],
  ['hr', 'how your team makes the hiring process clear to candidates',
    'I’d follow an application through each decision and look for moments when a candidate might be unsure what happens next. I’d ask the hiring team which information helps them make a consistent decision and where clearer guidance could save a candidate a second round of questions.'],
  ['finance', 'how your team keeps financial reporting accurate and on time',
    'I’d trace a figure from its source to the report where someone uses it. I’d ask who reviews any differences, how adjustments are recorded and where a missing detail could delay a decision. I’d pay particular attention to keeping the reasoning easy for another person to verify.'],
  ['healthcare', 'how your team maintains continuity of care across shifts',
    'I’d learn your procedures for sharing essential information and escalating a concern. Within the scope of the role, I’d ask how colleagues confirm that a request has reached the right person and how patients are kept informed about what will happen next.'],
  ['retail', 'how your team keeps service consistent during busy periods',
    'I’d spend time learning the questions customers ask most often and the points where they have to wait for help. I’d ask experienced colleagues how they divide responsibilities during a rush and how they make sure each customer gets a clear answer.'],
];
const general = ['general', 'what you would most like the person in this role to accomplish in the first few months',
  'I’d ask to follow a recent piece of work from the initial request to the person who used the result. Seeing where a question came up or a decision took longer than expected would help me understand where I could make an early contribution.'];

// A posting can select a problem to discuss, never supply prose for the
// letter or a claim about the applicant. Each example is a proposal.
const testingTopics = [
  ['pipeline',/\b(?:data pipelines?|etl|elt|extract,? (?:load,? transform|transform,? load))\b/i,
    'how to catch a data pipeline that finishes successfully but leaves the wrong records behind',
    'Suppose a load stops after writing part of a batch. I’d restart it with one corrected record and compare the result with a clean run of the same batch. Matching totals alone could hide a missing row and a duplicate of equal value.',
    'I’d also send the original record again after the correction. The test should show whether an older event can quietly overwrite a newer value, and which step accepted it.',
    'One more useful boundary is a change of schema halfway through the batch. I’d add a field to one record and leave it absent from the next, then check whether anyone reading the result can tell an omitted value from an explicit zero.'],
  ['domain',/\b(?:sales performance management|incentive compensation|sales commissions?|commission calculations?|territory planning|compensation plans?)\b/i,
    'how to check a commission when an account changes hands halfway through a period',
    'Suppose a sale closes on the day an account moves to a new territory. I’d ask which assignment governs the commission and put a sale on each side of that boundary. The two sellers’ statements should agree with the allocation rule and the total paid should reconcile with the sales record.',
    'Next I’d correct the original sale after the period closes. I’d check where an adjustment appears, whether the seller can trace it to the original sale and what happens if someone runs the calculation again.',
    'Splitting credit between sellers adds a rounding question. I’d use a sale whose commission cannot be divided evenly at the smallest currency unit and check which statement receives the remainder. That small difference matters when the rule applies to a month of sales.'],
  ['domain',/\b(?:reporting dashboards?|analytics dashboards?|data warehouses?|business intelligence)\b/i,
    'how to tell whether a change in a reported figure reflects the business or the way the figure was calculated',
    'I’d trace a single record from its source to a report, then change its effective date to the previous reporting period. A useful check would show which totals change and whether the person reading the report can tell when the underlying data was updated.',
    'For a second case I’d resend the original record after the correction. An older update can be valid in isolation and still give a misleading result if it quietly replaces newer information.',
    'Two people could open the same dashboard minutes apart and reasonably expect the same result. I’d save a snapshot on each side of a refresh and check whether an export can be tied back to the figures each person actually saw.'],
  ['domain',/\b(?:agentic|ai agents?|autonomous agents?|llms?|large language models?|generative ai|genai|ai systems?)\b/i,
    'how to judge an agent’s decisions when several routes to the same answer are valid',
    'I’d give an agent a task with a clear goal and a deliberate ambiguity. A useful test would show whether it asks for clarification before it acts. I’d review the individual decisions as well as the final result, since a plausible answer can hide a step the user never authorized.',
    'For a repeatable comparison, I’d run the same cases several times before and after a change. I’d keep examples where reviewers disagreed about the right response and use those disagreements to refine the criteria.',
    'For an agent that can change a record, I’d include a task where the user withdraws permission partway through. Even if the final answer reads well, the history of the record should show whether the agent stopped at the right time.'],
  ['domain',/\b(?:deliveries|last[- ]mile|dispatch(?:er|ing)?|couriers?|fleet management|logistics|route optimi[zs]ation)\b/i,
    'what happens when a delivery changes while a driver is offline',
    'Imagine a dispatcher reassigning a stop while a driver has a poor connection. I’d check what each person sees when the device reconnects, including whether an old update can undo a new assignment. A useful test would also check which notification ultimately reaches the customer.',
    'I’d put the sequence of events on one timeline and mark the last point at which everyone had the same information. That would give the team a concrete starting point for reproducing a discrepancy.',
    'A second driver might already have accepted the stop. I’d let each device reconnect in a different order and compare the final assignments. The key question is whether both drivers can still see the same stop as their responsibility.'],
  ['domain',/\b(?:payments?|checkout|e-?commerce|billing|transactions?)\b/i,
    'what a customer should see when a payment succeeds but the confirmation is delayed',
    'I’d interrupt a test transaction just after the payment goes through and try the same action again. The customer should be able to find out what happened without risking a second charge. I’d compare what the customer sees with the order history and the records available to support.',
    'I’d also check what happens when a delayed confirmation arrives after a refund. A second message could look reasonable on its own and still leave someone with the wrong impression about the balance.',
    'Another case worth testing is an order split across two shipments. I’d cancel one shipment before the original confirmation arrives, then compare the order total with the amount charged. Only the amount for the remaining items should survive the cancellation.'],
  ['specialty',/\b(?:accessibility|accessible design|wcag|screen readers?|axe-core)\b/i,
    'how someone using a keyboard can find and correct an error in a form',
    'I’d choose a task that involves several fields and deliberately leave an important one blank. Then I’d check where the keyboard focus moves, how the error is announced and whether the person can correct it without losing information already entered.',
    'I’d ask a colleague to try the same task without hints. A technically valid message can still be hard to act on, and the first place someone hesitates can show us exactly which wording needs attention.',
    'I’d also correct the first of two errors and submit the form again. Someone using a screen reader should be able to tell which error remains, where to find the field and whether the first correction has been retained.'],
  ['specialty',/\b(?:mobile|ios|android|appium|smartphones?)\b/i,
    'how a phone can preserve someone’s progress through an interruption',
    'I’d take a task that involves entering information and interrupt it with a call, a change of connection or a restart. On returning to the app, I’d check which details were kept and whether the user could tell if the last action went through.',
    'For a failure that appears on one device, I’d keep the inputs constant and vary the operating system and connection separately. I’d share the shortest set of steps that still produces the problem.',
    'A return from the background is a useful place to check the boundary between local and saved data. I’d make a change on a second device during the interruption, then see whether the first phone lets the person resolve a conflict before anything is overwritten.'],
  ['specialty',/\b(?:load testing|performance test(?:ing|s)?|stress tests?|jmeter|gatling|k6|locust|latency)\b/i,
    'how to spot the delays that an average response time can hide',
    'I’d agree on a realistic mix of short requests and longer tasks, then watch how the slowest responses change as demand rises. I’d keep the inputs and timing of each run so a colleague could compare two versions under the same conditions.',
    'The period after a surge would be worth checking too. A service can handle new requests quickly while earlier work is still waiting. I’d measure how long it takes for those users to receive a result.',
    'To tell waiting time from processing time, I’d note when a request enters the queue and when work actually starts. A rise in either interval can look identical to someone using the service, yet the remedies are quite different.'],
  ['specialty',/\b(?:apis?|restful|graphql|postman|microservices?|webhooks?|contract testing)\b/i,
    'how to keep an interface reliable when the systems on either side change independently',
    'I’d test what happens when a request reaches a service but its reply never reaches the caller. If the caller tries again, I’d check both the response and the resulting records. A successful response can still leave a duplicate that only becomes visible later.',
    'I’d keep one example each of an older request and a newer one. Running both against a proposed change would show whether an existing client could still complete its task after the update.',
    'I’d give each request a distinct reference and follow that reference from the caller through to the final record. The same timeline could show a client retry, a delayed response or a service that processed the request twice before sending a reply.'],
  ['tool',/\b(?:sql|databases?|data validation|data integrity|etl|migrations?)\b/i,
    'how to catch an incorrect result that still looks plausible on screen',
    'I’d build a small set of records whose expected totals we can calculate by hand. I’d include a duplicate, a missing value and an update that arrives late. Then I’d compare the result at each stage to find the first point where it differs from what we expected.',
    'After a correction, I’d check which downstream results should change and which should stay the same. A useful regression case would catch a fix that restores the total while assigning it to the wrong record.',
    'Another useful comparison would keep the overall total fixed while moving a record between two accounts. The summary should stay unchanged and each account should show its own adjustment. That case could catch a faulty join even when a check on the total passes.'],
  ['tool',/\b(?:playwright|cypress|selenium|cross[- ]browser|browsers?|web apps?|web applications?|end[- ]to[- ]end|e2e)\b/i,
    'how to keep a browser test useful as the page around it changes',
    'I’d pick a task a customer needs to finish and write down what success looks like in the customer’s own terms. I’d make the check follow visible controls, then verify the result after a refresh. That last step can reveal a change that appeared to save but never reached the server.',
    'For an intermittent failure, I’d compare one passing run and one failing run at the first point where the page behaved differently. That comparison would help distinguish a slow response from a genuine defect.',
    'For a page that changes frequently, I’d run the check on two versions with the same behavior and different layouts. A failure caused by moving a button would tell me which assumption about the page I should remove from the test.'],
  ['tool',/\b(?:ci[ /-]?cd|continuous integration|pipelines?|jenkins|github actions|deployment)\b/i,
    'which checks should run before every change and which can run less often',
    'I’d compare the time a check takes with the decisions it can change. A short check that catches a costly mistake belongs early in the review. For slower checks I’d look at the kinds of changes that have triggered failures and use those patterns to decide when to run them.',
    'When a check starts failing intermittently, I’d preserve the first failure and its context before rerunning it. A clean second run alone would tell us little about what a customer might encounter.',
    'I’d also look for pairs of checks that pass alone but fail together. Reversing their order and isolating the records each one creates would help show whether the delay came from a product defect or from tests that interfere with one another.'],
  ['tool',/\b(?:test automation|automated tests?|regression test(?:s|ing)?|test frameworks?|automation frameworks?)\b/i,
    'which failures are worth turning into automated checks',
    'I’d take a defect that escaped an earlier round of testing and trace the smallest change that would have revealed it. I’d try that check on the version with the defect and the version with the fix. Seeing it fail for the right reason matters as much as seeing it pass.',
    'Before adding the check to every run, I’d ask how often the behavior changes, what a failure costs users and whether a developer can act on the result without having to repeat the investigation.',
    'One way to test the value of that check would be to change the same behavior in a second part of the product. If a user can reach the defect by another route, I’d look for a common rule that both routes should satisfy.'],
];

// Prefer an explicit role section to corporate introductions, awards and
// benefits. Posting text may select a scenario, never supply a sentence.
function responsibilities(description) {
  const heading = /^[ \t]*(?:summary of the role(?: and team)?|about (?:the|this) (?:position|role|job)|(?:key |your |job )?responsibilities|what you(?:’ll|'ll| will) (?:be doing|do)|your (?:role|impact))(?:[ \t]*[:–—-])?[ \t]*$/im;
  const stop = /^[ \t]*(?:company benefits|(?:compensation (?:&|and) )?benefits|perks|about (?:us|the company)|what we offer|how to apply|equal opportunity)(?:[ \t]*[:–—-])?[ \t]*$/im;
  const start=heading.exec(description);
  const section=description.slice(start ? start.index+start[0].length : 0);
  return section.slice(0,stop.exec(section)?.index).trim() || description;
}

function testingTopic(title,description,proofs) {
  const matched = [];
  const lead = proofs[0]?.body ?? '';
  const others = proofs.slice(1).map(row=>row.body).join(' ');
  // A domain in the posting (e.g. deliveries) is a more useful prompt
  // for a proposed test than a tool shared by hundreds of unrelated roles.
  const priority = {pipeline:7,domain:6,specialty:3,tool:0};
  for (const [kind,pattern,question,plan,followup,boundary] of testingTopics) {
    const inTitle = pattern.test(title);
    if (!inTitle && !pattern.test(description)) continue;
    const first = pattern.test(lead), second = pattern.test(others);
    const score = (inTitle ? 10 : 0) + priority[kind] + (first ? 2 : second ? 1 : 0);
    matched.push({kind,question,plan,followup,boundary,score});
  }
  matched.sort((a,b)=>b.score-a.score);
  return matched[0];
}

// Extend the proposed check with a method anchored in the selected
// resume evidence. The role can suggest a question, never past tool use.
function pipelineMethod(terms) {
  const tool=terms.find(skill=>['SQL','API testing','Java','Python','TypeScript','JavaScript','C#','C++'].includes(skill));
  if (tool==='SQL') return 'I’d use SQL to compare the expected and actual rows by key and report the first difference, including the values on both sides. That would let a developer investigate one transformation without searching through a whole batch.';
  if (tool==='API testing') return 'I’d capture the input to the service and the response for each attempt. If the service reported success twice, the test would still check the final state of the affected records independently.';
  if (tool) return 'I’d use '+tool+' to generate the original and corrected batches from the same small fixture. Keeping the expected records separate from the code under test would help catch an error in the transformation itself.';
  return 'I’d keep the sample small enough for a reviewer to work through by hand. For each input record, the example would show its expected value after the interruption, the retry and the correction.';
}

function releaseCheck(description,proofs,terms) {
  if (/\b(?:mentor(?:ing)?|coach(?:ing)?)\b/i.test(description) &&
      proofs.some(row=>/\b(?:mentored|coached|trained|mentor|coach)\b/i.test(row.body)))
    return 'That case would make a useful pairing exercise with another engineer. We could each predict the result before running the check. A disagreement would give us a precise question to take to the product team before encoding an assumption in the test.';
  if (terms.some(term=>['Jenkins','CI/CD','GitHub Actions','GitLab CI'].includes(term)))
    return 'For each proposed change, I’d run the smallest version of this check first. The failure report should show the input, the expected result and the actual result together, so the author can repeat the failure locally before trying a fix.';
  if (/\b(?:agentic|AI[- ]enabled|AI[- ]powered|AI agents?)\b/i.test(description))
    return 'If an automated assistant suggested a cause for the failure, I’d ask it to point to the first unexpected result. Replaying that step independently would help the team tell a useful diagnosis from a plausible explanation.';
  return '';
}

function perspective(terms) {
  const has = (...skills) => skills.some(skill => terms.includes(skill));
  const browserTool = terms.find(term=>['Playwright','Cypress','Selenium'].includes(term));
  if (browserTool) return 'With '+browserTool+', I’d record the last action that succeeded and the first visible sign of failure. A developer could then reproduce the problem from a known starting point. I’d keep the test data separate for each run so a result could never depend on the order of the checks.';
  if (has('Test automation','Regression testing','API testing')) return 'For a regression check, I’d use a small set of fixed inputs and change one value at a time. When two versions disagree, a developer should be able to see the exact input, the result we expected and the first point where the behavior changed.';
  if (has('JMeter','k6','Gatling','Performance testing')) return 'I’m interested in the difference between an acceptable average and the delays individual users see at busy times. I’d compare results under several realistic conditions and check whether an improvement holds up when demand changes.';
  if (has('WCAG','axe','Accessibility testing')) return 'A useful accessibility review should help someone complete a real task. I’d pair the findings of a tool with a careful walkthrough of the task, including the steps a person takes to recover from an error.';
  if (has('CI/CD','Jenkins','GitHub Actions','Kubernetes','Terraform','Docker')) return 'I’d want anyone reviewing a change to be able to see what changed, how to recognize a problem and when to reverse it. Walking through those decisions before a release can reveal questions that are harder to answer under pressure.';
  if (has('Payroll','Bookkeeping','Accounting','Financial analysis')) return 'For a time-sensitive report, I’d make exceptions easy to spot. A colleague reviewing a difference should be able to see where it arose, who can resolve it and whether it affects the figures needed for a decision that day.';
  if (has('SQL')) return 'Using SQL, I’d compare individual records before looking at the totals. Two errors can cancel each other out in a summary. Checking for duplicate identifiers and missing rows first would give the person responsible for a discrepancy a short list of records to investigate.';
  if (has('Tableau','Excel','Power BI','Data analysis')) return 'To check a report, I’d pick a figure that changes sharply between two periods and separate the effect of new records from changes to existing ones. I’d make the calculation visible so a colleague could reproduce the result independently.';
  if (has('Customer service','HubSpot','Salesforce')) return 'I’d look for requests that reopened after an apparently successful reply. Comparing the first question with the follow-up can show exactly where someone got stuck. I’d try a revised reply on a similar request and check whether the customer could finish the task independently.';
  return '';
}

// When evidence is sparse, offer a concrete work sample the applicant could
// discuss. Never pad the draft with invented personal history or results.
function workSample(field) {
  if (field==='qa') return [
    'For example, consider a form that saves a change but loses its connection before the user sees a reply. A person might reasonably try again. I’d check whether that second attempt creates a duplicate, then reopen the form in a separate session to see what was actually saved.',
    'The timing matters. I’d run the same case with the interruption just before the save and again just after it. Comparing the results would help separate a problem with saving the change from a problem with telling the user it succeeded.',
    'I’d document the starting state and the steps to reproduce the failure, then give the report to someone who had never seen the problem. If they needed another detail to reproduce it, that detail would go into the test case.',
    'For a release decision, I’d explain which users could lose work, how they might recover and which behavior still needs checking. A developer could then weigh the impact of the defect against the risk of changing the code just before release.',
  ];
  const samples = {
    devops:'deployments of the same service',cloud:'changes to a service configuration',network:'network changes',
    cybersecurity:'incident reviews',rpa:'requests handled by the same process',inference:'requests with similar inputs',
    'forward-deployed':'customer requests', 'business-analyst':'changes to a business rule', data:'reports covering the same period',
    ai:'model responses to similar questions',software:'changes to the same feature',project:'milestones involving several teams',
    product:'feature requests',design:'attempts to complete the same task',support:'customer inquiries about the same issue',
    sales:'customer proposals',marketing:'campaigns for the same audience',hr:'candidate inquiries',
    finance:'adjustments to a report',healthcare:'anonymized shift handovers',retail:'requests for a return',
  };
  return [
    'I’d compare two recent '+(samples[field] ?? 'examples of the same task')+', one that went smoothly and one that needed a correction. I’d put the steps side by side and look for the first decision where the person doing the work had different information available.',
    'A missing detail might be easy to catch when the request first arrives and expensive to correct once several people have acted on it. I’d ask the person who had to make the correction which detail would have changed their decision.',
    'To test a proposed improvement, I’d give a colleague the original request with that detail included and ask how they would handle it. Their reasoning would show whether the extra information resolved the uncertainty or simply raised another question.',
    'I’d then try a case where the usual rule should not apply. If the change made it harder to handle an exception, I’d revise it before asking anyone to adopt it. I’d look at repeat requests and time spent on corrections to judge the result.',
    'The person who handled the first correction could review the revised example and point out any new difficulty it would create in daily use.',
  ];
}

function sentence(text) {
  return /[.!?]$/.test(text) ? text : text + '.';
}

function personalIntroduction(profile) {
  if (!profile) return '';
  if (/^\d/.test(profile)) return sentence('I have ' + profile);
  if (/^I\b/.test(profile)) return sentence(profile);
  const role = profile.replace(/^(?:an? )/i, '');
  return sentence('I’m ' + (/^(?:[aeiou]|SDET\b)/i.test(role) ? 'an ' : 'a ') + role);
}

const words = text => text.trim().split(/\s+/).length;

function asSentence(proof,index) {
  const firstPerson = proof.body.replace(/^(?:I )?(\w)/i, (_, initial) => initial.toLowerCase());
  return sentence((index===1 ? 'I also ' : 'I ') + firstPerson);
}

export function makeLetter(title, company, name, result, description = '',tone='standard',length='standard') {
  const role = title ? 'the ' + title + ' position' : 'the open position';
  const position = role + (company ? ' at ' + company : '');
  const [field,topic,plan] = plans.find(([role]) => matchesJob({ title }, { role })) ?? general;
  const proofs = [...(result.letterProofs ?? result.proofs)];
  let profile = result.profile;
  const focus = result.focus.slice(0,5);
  const duties=field==='qa' ? responsibilities(description) : '';
  const context = field === 'qa' ? testingTopic(title,duties,proofs) : null;
  const formal=tone==='formal', warm=tone==='warm';
  const greeting=formal ? 'Dear Hiring Committee,' : warm ? 'Hello hiring team,' : 'Dear hiring team,';
  const signoff = name ? (warm ? 'Warm regards,' : formal ? 'Yours sincerely,' : 'Sincerely,')+'\n'+name : '';
  const listed = labels => new Intl.ListFormat('en').format(labels);

  // "Regression testing" is a phrase, "API testing" and "Robot Framework" are names.
  const plainCase = skill => /^(?:\p{Lu}\p{Ll}+ \p{Ll}[\p{Ll} -]*|Microservices|Mentorship|Accessibility)$/u.test(skill) ? skill[0].toLowerCase()+skill.slice(1) : skill;

  // Say which job this is and who is applying. Then name only the posting's
  // terms that the examples in the next paragraph really show.
  function opening() {
    const shown = result.matchedSkills.filter(skill=>!/^(?:Test (?:cases|plans|automation)|Debugging|Problem solving|Communication)$/.test(skill) &&
      hasTerm(description,skill) && proofs.some(proof=>hasTerm(proof.body,skill) &&
        // A phrase counts only when the example says it, never through a synonym.
        (plainCase(skill)===skill || proof.body.toLowerCase().includes(skill.toLowerCase().replace(/(?:s|ing)$/,''))))).slice(0,proofs.length>3 ? 5 : 3);
    const asks = shown.length ? 'Your posting asks for ' + listed(shown.map(plainCase)) +
      (proofs.length>1 ? ', and these examples show my experience with ' : ', and this example shows my experience with ') + (shown.length>1 ? 'them.' : 'it.') : '';
    // No example names a wanted skill, but the resume does. Say only that.
    const known = asks || !proofs.length ? [] : result.matchedSkills.filter(skill=>hasTerm(description,skill)).slice(0,3);
    const covers = known.length ? 'Your posting asks for ' + listed(known.map(plainCase)) + ', and my resume includes ' +
      (known.length>2 ? 'all of them.' : known.length>1 ? 'both.' : 'it.') : '';
    return [sentence((formal?'I am applying for ':'I’m applying for ')+position),personalIntroduction(profile?.body),asks || covers].filter(Boolean).join(' ');
  }
  function evidence() {
    // An explicit skills statement supports naming tools, never an invented
    // project, outcome or duration for an individual tool.
    const tools=result.profileSkills?.filter(skill=>focus.includes(skill) && (!profile || !hasTerm(profile.body,skill.term)));
    const skills=tools?.length ? 'My skills include '+listed(tools.map(item=>item.label))+'.' : '';
    const rows=proofs.map(asSentence);
    // Four or five examples read better as two short paragraphs.
    const first=rows.length>3 ? rows.slice(0,2) : rows, rest=rows.slice(first.length);
    return [[skills,...first].filter(Boolean).join(' '),rest.join(' ')].filter(Boolean).join('\n\n');
  }
  function question() {
    return result.roleOnly ? 'I’d like to learn more about ' + (context?.question ?? topic) + '.' : context
      ? 'Your posting raised a question for me about ' + context.question + '.'
      : 'Your posting left me curious about ' + topic + '.';
  }
  function invitation() {
    const terms = listed(focus.slice(0,2).map(({label})=>{
      const name = canonicalSkill(label);
      return plainCase(name.toLowerCase()===label.toLowerCase() ? name : label);
    }));
    const team = company && company.length <= 48 ? ' at ' + company : ' on your team';
    const opener = formal ? 'I would welcome the opportunity to discuss how to put ' :
      warm ? 'I’d be glad to talk with you about how to put ' : 'I’d welcome a conversation about how to put ';
    const skills = terms && !context ? opener + terms + ' to work' + team + '.' : '';
    const closing=warm ? 'Thank you for taking the time to get to know my work.' : 'Thank you for considering my application.';
    const interest = context?.kind==='pipeline' ? 'which data errors are hardest for your team to trace and how you decide when it’s safe to rerun a load' : topic;
    const discussion = (formal?'I would welcome a conversation about ':warm?'I’d love to hear ':'I’d like to discuss ') + interest + '.';
    return [context && discussion,skills,closing].filter(Boolean).join(' ');
  }
  let proposal = question() + ' ' + (context?.plan ?? plan), extra = '';
  const paragraphs = () => [greeting,opening(),evidence(),proposal,extra,invitation(),signoff];
  const letter = () => paragraphs().filter(Boolean).join('\n\n');
  const count = () => words(letter());
  // General advice says nothing about this job. Leave it out when the real
  // examples already make a letter of reasonable length.
  if (!context && !result.roleOnly && proofs.length>1) {
    const general = proposal;
    proposal = '';
    if (count()<100) proposal = general;
  }
  // The applicant's own work matters most. Give up the proposed approach
  // first, then the last example, and keep even a long first one.
  if (count()>350 && proposal) proposal=question();
  while (count()>350 && proofs.length>2) proofs.pop();
  if (count()>350) profile=undefined;
  if (count()>350) proposal='';
  while (count()>350 && proofs.length>1) proofs.pop();
  while (count()>350 && focus.length) focus.pop();
  function finish() {
    const body=paragraphs().slice(1,6).join(' ');
    return {letterText:letter(),focus:focus.filter(link=>hasTerm(body,link.term)),proofs,profile};
  }
  if (length==='brief') {
    if (proofs.length || profile) proposal='';
    return finish();
  }
  // Two or more examples make the case. Never pad them with general advice.
  if (proofs.length>1) return finish();
  if (context && count()+words(context.followup)<=350) proposal+=' '+context.followup;
  const demonstrated=proofs.flatMap(proof=>result.matchedSkills.filter(skill=>hasTerm(proof.body,skill)));
  const terms=[...new Set([...demonstrated,...focus.map(item=>item.term)])];
  const method=context?.kind==='pipeline' ? pipelineMethod(terms) : perspective(terms);
  if (method && count()+words(method)<=350) extra=method;
  if (count()<200 && field==='qa') {
    const release=releaseCheck(duties,proofs,terms);
    if (release) extra=[extra,release].filter(Boolean).join(' ');
  }
  // Finish a single job-specific case instead of appending unrelated
  // examples to meet the standard length. Sparse drafts still have a plan.
  if (count()<200) {
    const sample=context ? [
      context.boundary,
      'For a release decision, I’d include the starting conditions, the first unexpected result and a comparison with the last working version. That would give the team a concrete way to judge who could be affected and whether a correction can safely wait.',
      'Before adding the check to a shared suite, I’d ask a colleague to reproduce the issue from the report alone. Any detail they needed to ask about would go into the example so another person could repeat it independently.',
      'I’d bring the smallest version of that test to a discussion with the team and ask what it might miss under real working conditions.',
    ] : workSample(field);
    for (const [index,part] of sample.entries()) {
      if (count()>=200) break;
      extra+=(extra ? (index%2===1 ? ' ' : '\n\n') : '')+part;
    }
  }
  return finish();
}
