import { matchesJob } from './jobs.mjs';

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
  ['domain',/\b(?:agentic|ai agents?|autonomous agents?|llms?|large language models?|generative ai|genai|ai systems?)\b/i,
    'how to judge an agent’s decisions when several routes to the same answer are valid',
    'I’d give an agent a task with a clear goal and a deliberate ambiguity. A useful test would show whether it asks for clarification before it acts. I’d review the individual decisions as well as the final result, since a plausible answer can hide a step the user never authorized.',
    'For a repeatable comparison, I’d run the same cases several times before and after a change. I’d keep examples where reviewers disagreed about the right response and use those disagreements to refine the criteria.'],
  ['domain',/\b(?:deliveries|last[- ]mile|dispatch(?:er|ing)?|couriers?|fleet management|logistics|route optimi[zs]ation)\b/i,
    'what happens when a delivery changes while a driver is offline',
    'Imagine a dispatcher reassigning a stop while a driver has a poor connection. I’d check what each person sees when the device reconnects, including whether an old update can undo a new assignment. A useful test would also check which notification ultimately reaches the customer.',
    'I’d put the sequence of events on one timeline and mark the last point at which everyone had the same information. That would give the team a concrete starting point for reproducing a discrepancy.'],
  ['domain',/\b(?:payments?|checkout|e-?commerce|billing|transactions?)\b/i,
    'what a customer should see when a payment succeeds but the confirmation is delayed',
    'I’d interrupt a test transaction just after the payment goes through and try the same action again. The customer should be able to find out what happened without risking a second charge. I’d compare what the customer sees with the order history and the records available to support.',
    'I’d also check what happens when a delayed confirmation arrives after a refund. A second message could look reasonable on its own and still leave someone with the wrong impression about the balance.'],
  ['specialty',/\b(?:accessibility|accessible design|wcag|screen readers?|axe-core)\b/i,
    'how someone using a keyboard can find and correct an error in a form',
    'I’d choose a task that involves several fields and deliberately leave an important one blank. Then I’d check where the keyboard focus moves, how the error is announced and whether the person can correct it without losing information already entered.',
    'I’d ask a colleague to try the same task without hints. A technically valid message can still be hard to act on, and the first place someone hesitates can show us exactly which wording needs attention.'],
  ['specialty',/\b(?:mobile|ios|android|appium|smartphones?)\b/i,
    'how a phone can preserve someone’s progress through an interruption',
    'I’d take a task that involves entering information and interrupt it with a call, a change of connection or a restart. On returning to the app, I’d check which details were kept and whether the user could tell if the last action went through.',
    'For a failure that appears on one device, I’d keep the inputs constant and vary the operating system and connection separately. I’d share the shortest set of steps that still produces the problem.'],
  ['specialty',/\b(?:load testing|performance test(?:ing|s)?|stress tests?|jmeter|gatling|k6|locust|latency)\b/i,
    'how to spot the delays that an average response time can hide',
    'I’d agree on a realistic mix of short requests and longer tasks, then watch how the slowest responses change as demand rises. I’d keep the inputs and timing of each run so a colleague could compare two versions under the same conditions.',
    'The period after a surge would be worth checking too. A service can handle new requests quickly while earlier work is still waiting. I’d measure how long it takes for those users to receive a result.'],
  ['specialty',/\b(?:apis?|restful|graphql|postman|microservices?|webhooks?|contract testing)\b/i,
    'how to keep an interface reliable when the systems on either side change independently',
    'I’d test what happens when a request reaches a service but its reply never reaches the caller. If the caller tries again, I’d check both the response and the resulting records. A successful response can still leave a duplicate that only becomes visible later.',
    'I’d keep one example each of an older request and a newer one. Running both against a proposed change would show whether an existing client could still complete its task after the update.'],
  ['tool',/\b(?:sql|databases?|data validation|data integrity|etl|migrations?)\b/i,
    'how to catch an incorrect result that still looks plausible on screen',
    'I’d build a small set of records whose expected totals we can calculate by hand. I’d include a duplicate, a missing value and an update that arrives late. Then I’d compare the result at each stage to find the first point where it differs from what we expected.',
    'After a correction, I’d check which downstream results should change and which should stay the same. A useful regression case would catch a fix that restores the total while assigning it to the wrong record.'],
  ['tool',/\b(?:playwright|cypress|selenium|cross[- ]browser|browsers?|web apps?|web applications?|end[- ]to[- ]end|e2e)\b/i,
    'how to keep a browser test useful as the page around it changes',
    'I’d pick a task a customer needs to finish and write down what success looks like in the customer’s own terms. I’d make the check follow visible controls, then verify the result after a refresh. That last step can reveal a change that appeared to save but never reached the server.',
    'For an intermittent failure, I’d compare one passing run and one failing run at the first point where the page behaved differently. That comparison would help distinguish a slow response from a genuine defect.'],
  ['tool',/\b(?:ci[ /-]?cd|continuous integration|pipelines?|jenkins|github actions|deployment)\b/i,
    'which checks should run before every change and which can run less often',
    'I’d compare the time a check takes with the decisions it can change. A short check that catches a costly mistake belongs early in the review. For slower checks I’d look at the kinds of changes that have triggered failures and use those patterns to decide when to run them.',
    'When a check starts failing intermittently, I’d preserve the first failure and its context before rerunning it. A clean second run alone would tell us little about what a customer might encounter.'],
];

function testingTopicsFor(title,description,proofs) {
  const matched = [];
  const lead = proofs[0]?.body ?? '';
  const others = proofs.slice(1).map(row=>row.body).join(' ');
  // A domain in the posting (e.g. deliveries) is a more useful prompt
  // for a proposed test than a tool shared by hundreds of unrelated roles.
  const priority = {domain:6,specialty:3,tool:0};
  for (const [kind,pattern,question,plan,followup] of testingTopics) {
    const inTitle = pattern.test(title);
    if (!inTitle && !pattern.test(description)) continue;
    const first = pattern.test(lead), second = pattern.test(others);
    const score = (inTitle ? 10 : 0) + priority[kind] + (first ? 2 : second ? 1 : 0);
    matched.push({question,plan,followup,score,first,second});
  }
  matched.sort((a,b)=>b.score-a.score);
  const [primary,...remaining] = matched;
  return [primary,remaining.find(row=>row.second) ?? remaining.find(row=>row.first)];
}

function perspective(terms) {
  const has = (...skills) => skills.some(skill => terms.includes(skill));
  if (has('Playwright','Cypress','Selenium','Test automation')) return 'A useful automated check should tell a developer which step failed, what happened instead and how to reproduce the problem. I’d pay as much attention to the clarity of that information as to the number of checks running.';
  if (has('JMeter','k6','Gatling','Performance testing')) return 'I’m interested in the difference between an acceptable average and the delays individual users see at busy times. I’d compare results under several realistic conditions and check whether an improvement holds up when demand changes.';
  if (has('WCAG','axe','Accessibility testing')) return 'A useful accessibility review should help someone complete a real task. I’d pair the findings of a tool with a careful walkthrough of the task, including the steps a person takes to recover from an error.';
  if (has('CI/CD','Jenkins','GitHub Actions','Kubernetes','Terraform','Docker')) return 'I’d want anyone reviewing a change to be able to see what changed, how to recognize a problem and when to reverse it. Walking through those decisions before a release can reveal questions that are harder to answer under pressure.';
  if (has('Payroll','Bookkeeping','Accounting','Financial analysis')) return 'For a time-sensitive report, I’d make exceptions easy to spot. A colleague reviewing a difference should be able to see where it arose, who can resolve it and whether it affects the figures needed for a decision that day.';
  if (has('SQL','Tableau','Excel','Power BI','Data analysis')) return 'One question I’d ask early is how the team checks a result that looks plausible but falls outside the usual pattern. I’d want another colleague to be able to follow the reasoning and reproduce the result independently.';
  return 'I’d make the first version of my work easy for a colleague to review. A concrete example gives us something to question together and helps us catch misunderstandings while there is still time to adjust the approach.';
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
  const proofs = [...result.proofs];
  let profile = result.profile;
  const focus = result.focus.slice(0,5);
  const [context,secondary] = field === 'qa' ? testingTopicsFor(title,description,proofs) : [];
  const formal=tone==='formal', warm=tone==='warm';
  const greeting=formal ? 'Dear Hiring Committee,' : warm ? 'Hello hiring team,' : 'Dear hiring team,';
  const signoff = name ? (warm ? 'Warm regards,' : formal ? 'Yours sincerely,' : 'Sincerely,')+'\n'+name : '';

  // Open with a concrete achievement when the resume supports one. Keep
  // numbers, qualifiers and evidence intact even on unusually long drafts.
  function opening() {
    const intro = proofs.length
      ? asSentence(proofs[0],0) + ' That work drew me to ' + position
      : 'I’m applying for ' + position;
    return sentence(intro) + (context
      ? ' Your description made me think about ' + context.question + '.'
      : ' Your posting left me curious about ' + topic + '.');
  }
  function background() {
    return [personalIntroduction(profile?.body), ...proofs.slice(1).map((proof,i)=>asSentence(proof,i+1))].filter(Boolean).join(' ');
  }
  function invitation() {
    const terms = new Intl.ListFormat('en').format(focus.map(row=>row.label));
    const team = company && company.length <= 48 ? ' at ' + company : ' on your team';
    const opener = formal ? 'I would welcome the opportunity to discuss how to put ' :
      warm ? 'I’d be glad to talk with you about how to put ' : 'I’d welcome a conversation about how to put ';
    const skills = terms ? opener + terms + ' to work' + team + '.' : '';
    const closing=warm ? 'Thank you for taking the time to get to know my work.' : 'Thank you for considering my application.';
    return [context && 'I’d like to hear ' + topic + '.',skills,closing].filter(Boolean).join(' ');
  }
  const paragraphs = [greeting,opening(),context?.plan ?? plan,background(),'',invitation(),signoff];
  const letter = () => paragraphs.filter(Boolean).join('\n\n');
  const count = () => words(letter());
  if (count()>350 && profile) { profile=undefined; paragraphs[3]=background(); }
  while (count()>350 && focus.length) { focus.pop(); paragraphs[5]=invitation(); }
  while (count()>350 && proofs.length>1) { proofs.pop(); paragraphs[3]=background(); }
  // Omit a proposal before dropping even a long first work example.
  if (count()>350) paragraphs[2]='';
  // Shorten the proposed approach, leaving the person's actual examples intact.
  if (length==='brief') {
    if (proofs.length || profile) paragraphs[2]='';
    return {letterText:letter(),focus,proofs,profile};
  }
  const detail = context?.followup ?? perspective(focus.map(item=>item.term));
  if (count()+words(detail)<=350) {
    if (context) paragraphs[2]+=' '+detail;
    else paragraphs[4]=detail;
  }
  if (count()<250 && secondary) paragraphs[4]=secondary.plan;
  if (count()<250 && proofs.length) {
    const example = proofs.length===1 ? 'that example' : 'these examples';
    const discussion = 'In an interview, I could walk you through ' + example +
      ' in detail. We could compare the constraints behind that work with those your team faces and discuss what I would adapt.';
    paragraphs[3] = [paragraphs[3],discussion].filter(Boolean).join(' ');
  }
  if (count()<250) {
    const note = field === 'qa'
      ? 'A short example that a developer can run independently makes a defect easier to investigate. I’d include the expected result and the smallest change in the inputs that makes the problem appear.'
      : 'Another useful check is to ask the person who depends on the result what they would still have to do by hand. Their answer could change which improvement is worth making first.';
    paragraphs[4]=[paragraphs[4],note].filter(Boolean).join(' ');
  }
  if (count()<250) {
    paragraphs[2] += field === 'qa'
      ? ' A conversation with someone who handles customer questions would help me choose which cases to try first. I’d ask what people find confusing and which mistakes are hardest for them to undo.'
      : ' A recent example that the team considers particularly successful would give me a useful point of comparison. I’d want to understand what made that outcome possible and what might be harder to repeat.';
  }
  if (count()<250) {
    paragraphs[5] = 'What would you want a new colleague to take ownership of first? Your answer would help me understand what to learn early and where I could be most useful.\n\n' + paragraphs[5];
  }
  if (count()<250) {
    paragraphs[4] += ' I’d leave a short account of what we tried, what we learned and what still needs an answer, so the next person could pick up the work easily.';
  }
  if (count()<250) {
    paragraphs[5] = 'I’d also like to learn how you support new colleagues as they take on unfamiliar tasks and how you give feedback on their first assignments. ' + paragraphs[5];
  }
  return {letterText:letter(), focus, proofs, profile};
}
