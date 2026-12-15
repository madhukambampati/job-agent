// Owner-approved public destinations. Never put applicant or job text in a URL.
// Each row groups aliases or related terms under the actual lesson topic.
const home='https://techvisual-fresher-roadmaps.techvisual.pages.dev';
const resources=[
  ['Playwright','/learn/testing/playwright-and-the-page-object-model','Playwright'],
  ['Selenium','/learn/testing/selenium','Selenium'],
  ['Cypress','/learn/testing/cypress','Cypress'],
  ['API testing','/learn/testing/api-testing','API testing','Postman','Rest Assured','SoapUI'],
  ['Performance and load testing','/learn/testing/performance-load-testing','Performance testing','Load testing','JMeter','k6','Locust','Gatling','LoadRunner'],
  ['Web accessibility','/learn/testing/web-accessibility-testing','WCAG','axe','Accessibility testing'],
  ['Test case design','/learn/testing/test-case-design-techniques','Test design','Manual testing','Functional testing'],
  ['Test automation path','/career-paths/qa-automation','Test automation','Test frameworks','Appium','WebdriverIO','Pytest','JUnit','TestNG'],
  ['Git branches','/learn/git/branches-and-merging','Git'],
  ['CI pipelines','/learn/cicd/continuous-integration-pipelines','CI/CD','GitHub Actions','GitLab CI','CircleCI','Azure DevOps'],
  ['Jenkins','/learn/cicd/jenkins','Jenkins'],
  ['Argo CD','/learn/cicd/gitops-with-argo-cd','Argo CD'],
  ['Docker images','/learn/docker/images-vs-containers','Docker'],
  ['Kubernetes deployments','/learn/kubernetes/pods-deployments-and-replicasets','Kubernetes','CKA','CKAD'],
  ['Terraform','/learn/iac/terraform-plan-apply','Terraform'],
  ['Ansible','/learn/iac/ansible-and-configuration-management','Ansible'],
  ['Linux processes','/learn/linux/processes-and-signals','Linux','Unix'],
  ['AWS path','/career-paths/aws','AWS','CloudFormation','Lambda'],
  ['Azure path','/career-paths/azure','Azure'],
  ['Cloud engineering path','/career-paths/cloud','Google Cloud'],
  ['Identity and access','/learn/cloud/identity-and-access-management','IAM'],
  ['Security path','/career-paths/security','Cybersecurity','Network security','Security testing'],
  ['Threat detection','/learn/security/threat-detection-siem','SIEM','Splunk'],
  ['Network routing','/learn/networking/routing-vlans','BGP','OSPF','VLAN'],
  ['TCP and UDP','/learn/networking/tcp-vs-udp','TCP/IP'],
  ['Network engineering path','/career-paths/network-engineer','CCNA','CCNP','DNS','Wireshark','VPN'],
  ['SQL joins','/learn/databases/tables-keys-and-joins','SQL','MySQL','PostgreSQL','SQLite'],
  ['API design','/learn/apis/rest-vs-graphql-vs-grpc','REST API','GraphQL','gRPC'],
  ['Power BI','/learn/data-engineering/power-bi','Power BI'],
  ['ETL and ELT','/learn/data-engineering/etl-vs-elt','ETL','ELT'],
  ['Apache Spark','/learn/data-engineering/spark','Apache Spark','PySpark'],
  ['Kafka','/learn/kafka/topics-partitions-and-offsets','Kafka'],
  ['Data engineering path','/career-paths/data-engineer','Data engineering','Data pipelines'],
  ['Data analyst path','/career-paths/data-analyst','Data analysis','Tableau'],
  ['Requirements and acceptance criteria','/learn/testing/requirements-acceptance-criteria','Requirements gathering'],
  ['Business analyst path','/career-paths/business-analyst','Business analysis','Process mapping'],
  ['Machine learning path','/career-paths/ml-engineer','Machine learning','PyTorch','TensorFlow'],
  ['Model drift','/learn/ai/mlops-model-drift','MLOps'],
  ['LLM inference','/learn/ai/llm-inference-serving','vLLM','TensorRT'],
  ['Language models','/learn/ai/how-llms-work','LLM'],
  ['Retrieval-augmented generation','/learn/ai/rag','RAG'],
  ['AI agent loop','/learn/ai/agent-loop','AI agents','LangChain','LangGraph'],
];
const bySkill=new Map();
for(const [label,path,...terms] of resources) {
  for(const term of terms) bySkill.set(term,{label,href:home+path});
}
export function learningLinks(breakdown) {
  const result=new Map();
  for(const item of [...breakdown].sort((a,b)=>b.weight-a.weight)) {
    if(item.kind!=='skill' || item.evidence) continue;
    for(const skill of item.skill.split(' or ')) {
      const entry=bySkill.get(skill);
      if(entry) result.set(entry.href,entry);
      if(result.size===5) return [...result.values()];
    }
  }
  return [...result.values()];
}
