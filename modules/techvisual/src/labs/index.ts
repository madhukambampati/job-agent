import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { Question } from "../quiz";

/**
 * Each lab follows the brief's lesson shape: analogy, explanation, visualisation, experiment,
 * failure, recovery, quiz and interview preparation. All content is original.
 */
export interface Lab {
  id: string;
  title: string;
  topic: string;
  summary: string;
  analogy: string;
  explanation: string[];
  /** What to try in the interactive part. */
  experiment: string[];
  failure: string;
  recovery: string;
  quiz: Question[];
  interview: { q: string; a: string }[];
  references: { title: string; url: string }[];
  Interactive: LazyExoticComponent<ComponentType>;
}

export const LABS: Lab[] = [
  {
    id: "web-request",
    title: "What happens when you open a web page",
    topic: "Networking: DNS, TCP, TLS and HTTP",
    summary: "Follow one page load from a name to an address to a response, then break it two ways and fix it.",
    analogy: "Visiting a shop you've only heard the name of: first you look up its address in a directory (DNS), then you travel there and knock (TCP), check the shopkeeper's ID and agree on a private language (TLS), and finally ask for what you want (HTTP).",
    explanation: [
      "Computers reach each other by numeric IP addresses, but people type names. The Domain Name System (DNS) turns a name such as example.com into an address. Your device asks a resolver, which walks the hierarchy (root servers, then the servers for .com, then the domain's own authoritative servers) unless it already has the answer cached.",
      "Each DNS answer carries a time-to-live (TTL) that says how long it may be cached. Caching is why most lookups take a few milliseconds instead of several round trips.",
      "With an address, the browser opens a TCP connection (a three-way handshake). For HTTPS it then runs a TLS handshake: the server presents a certificate proving it owns the name, and both sides agree on encryption keys.",
      "Only then does HTTP start: the browser sends a request line (method and path) and headers; the server replies with a status code (200 OK, 404 Not Found, 503 Service Unavailable…), headers and usually a body.",
    ],
    experiment: [
      "Play the default run and count the DNS messages. Then tick \"Resolver already has the answer cached\" and compare.",
      "Untick \"Use HTTPS\": which step disappears, and which port does TCP use now?",
      "Choose each failure, play it, then tick \"Show recovery\".",
    ],
    failure: "Two common failures look similar to users but are very different: NXDOMAIN means the name has no DNS record, so no server is ever contacted; 503 means the server was reached but can't handle the request right now.",
    recovery: "A missing record is fixed at the source (correct the name or add the record) and then waits out the cached negative answer; retrying immediately doesn't help. A 503 is usually temporary: clients wait (honouring Retry-After, or backing off exponentially) and retry safe requests such as GET, while operators add capacity.",
    quiz: [
      { id: "wr1", prompt: "What does a DNS resolver do when it has a fresh cached answer?", options: ["Asks the root servers anyway", "Answers immediately from its cache", "Opens a TCP connection to the website", "Returns NXDOMAIN"], answer: 1, explain: "Within the record's TTL, the resolver answers from its cache without contacting the root, TLD or authoritative servers." },
      { id: "wr2", prompt: "Which step proves that the server really is example.com?", options: ["The TCP handshake", "The DNS answer", "The TLS certificate check", "The HTTP status code"], answer: 2, explain: "In the TLS handshake the server presents a certificate for the name, which the browser verifies." },
      { id: "wr3", prompt: "A user sees NXDOMAIN. What is true?", options: ["The web server crashed", "No connection to a web server was attempted", "The TLS certificate expired", "The server returned 503"], answer: 1, explain: "NXDOMAIN is a DNS answer: the name doesn't exist, so the browser never gets an address to connect to." },
      { id: "wr4", prompt: "What is the best client behaviour after a 503 with Retry-After: 30?", options: ["Retry immediately in a loop", "Wait about 30 seconds, then retry", "Switch the request from GET to POST", "Clear the DNS cache"], answer: 1, explain: "Retry-After tells the client when the server expects to cope again; hammering it makes the overload worse." },
    ],
    interview: [
      { q: "Walk me through what happens when you type a URL and press Enter.", a: "Parse the URL; resolve the host name through DNS (browser and OS caches, then a resolver that may walk root → TLD → authoritative); open a TCP connection; for HTTPS do the TLS handshake and validate the certificate; send the HTTP request; receive the status, headers and body; then fetch sub-resources and render. Mention caching at each layer and that HTTP/2 and HTTP/3 change the transport details." },
      { q: "How would you tell a DNS problem from a server problem?", a: "Resolve the name separately (for example with nslookup or dig). If resolution fails or returns the wrong address, it's DNS. If it resolves but the connection is refused, times out, or returns 5xx, it's the network path or the server." },
      { q: "Why are GET requests safe to retry but POST requests often aren't?", a: "GET is defined as safe and idempotent: repeating it doesn't change server state. A POST may create something each time, so retrying blindly can duplicate orders or payments unless the API supports idempotency keys." },
    ],
    references: [
      { title: "MDN: An overview of HTTP", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview" },
      { title: "RFC 9110: HTTP Semantics", url: "https://www.rfc-editor.org/rfc/rfc9110" },
      { title: "RFC 1034: Domain Names, Concepts and Facilities", url: "https://www.rfc-editor.org/rfc/rfc1034" },
    ],
    Interactive: lazy(() => import("./WebRequest")),
  },
  {
    id: "load-balancing",
    title: "Load balancing and self-healing",
    topic: "Cloud: replicas, load balancers and controllers (Kubernetes-style)",
    summary: "Spread traffic over replicas, knock out a node, and watch a controller restore the desired state.",
    analogy: "A restaurant with several cooks: a host sends each new order to the next free cook (load balancing). The manager has a rule, \"there are always three cooks on shift\"; if one goes home sick, the manager calls in a replacement (self-healing).",
    explanation: [
      "Running several identical copies (replicas) of a service lets it handle more traffic and survive the loss of one copy. A load balancer sits in front and spreads requests across the copies that are ready; this simulation uses round-robin, one of the simplest strategies.",
      "In systems such as Kubernetes, you declare the desired state (\"3 replicas\") and a controller keeps comparing it with the actual state, creating or removing copies until they match. This repeated compare-and-fix is called a reconciliation loop.",
      "A new copy isn't useful the moment it starts: it must pass a readiness check before the load balancer sends it traffic. Here that takes one time step.",
      "Copies are spread across machines (nodes) so that one machine failing doesn't take everything down.",
    ],
    experiment: [
      "Send requests a few times and check that the counts stay even across pods.",
      "Fail a node with the controller running: which pod is lost, where is its replacement started, and when does it start receiving traffic?",
      "Untick the controller, fail another node, and send requests. Then run the controller once.",
      "Fail every node and send requests: what does the load balancer report?",
    ],
    failure: "When a node dies, its pods disappear at once. Until a replacement is ready, the remaining pods carry all the traffic; if no ready pod is left, requests fail. Without a controller, the reduced capacity stays reduced.",
    recovery: "The controller notices that fewer replicas exist than desired and schedules replacements on healthy nodes. After the readiness check, the load balancer includes them. Spare capacity (more replicas than the minimum, spread across nodes) is what keeps users from noticing.",
    quiz: [
      { id: "lb1", prompt: "What does a reconciliation loop do?", options: ["Restarts every pod on a schedule", "Compares desired and actual state and acts to make them match", "Balances requests across pods", "Deletes failed nodes"], answer: 1, explain: "A controller repeatedly compares what you declared with what exists and creates or removes resources to close the gap." },
      { id: "lb2", prompt: "Why doesn't a newly started pod receive traffic immediately?", options: ["It must pass a readiness check first", "Load balancers only update once a day", "It has no IP address", "Round-robin skips new pods forever"], answer: 0, explain: "Traffic goes only to pods reported ready, so users don't hit a copy that is still starting." },
      { id: "lb3", prompt: "Three replicas run, one per node. One node fails and the controller is stopped. What happens?", options: ["Three replicas keep running", "Two replicas serve all traffic until someone acts", "All requests fail", "The failed node restarts its pods itself"], answer: 1, explain: "Without the controller, nothing replaces the lost pod, so capacity stays at two." },
      { id: "lb4", prompt: "Why spread replicas across nodes?", options: ["It makes each request faster", "One node failing then can't take down every replica", "Nodes can only run one pod", "It reduces the number of pods needed"], answer: 1, explain: "Spreading removes the single point of failure." },
    ],
    interview: [
      { q: "What's the difference between liveness and readiness checks?", a: "Readiness decides whether a pod receives traffic (it can be temporarily unready, for example while warming a cache). Liveness decides whether the container should be restarted because it's stuck. Mixing them up causes either traffic to broken pods or needless restart loops." },
      { q: "How would you make a service survive a node failure?", a: "Run at least two replicas, spread them across nodes or zones (anti-affinity or topology spread constraints), use readiness checks, keep pods stateless or replicate state, set a pod disruption budget, and make sure the load balancer health checks are correct." },
      { q: "Round-robin vs least-connections: when does it matter?", a: "Round-robin assumes requests cost about the same. When some requests are much slower, least-connections (or least-latency) avoids piling work onto a busy replica." },
    ],
    references: [
      { title: "Kubernetes: Deployments", url: "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/" },
      { title: "Kubernetes: Controllers", url: "https://kubernetes.io/docs/concepts/architecture/controller/" },
      { title: "Kubernetes: Liveness, readiness and startup probes", url: "https://kubernetes.io/docs/concepts/workloads/pods/probes/" },
    ],
    Interactive: lazy(() => import("./Cluster")),
  },
  {
    id: "tokenization",
    title: "How language models read text: tokens",
    topic: "AI: tokenization with byte-pair encoding",
    summary: "Train a toy tokenizer, watch frequent letter pairs merge into tokens, and see why unfamiliar words cost more tokens.",
    analogy: "Shorthand: a note-taker who writes \"the\" and \"ing\" as single squiggles because they come up all the time, but spells out a rare word letter by letter.",
    explanation: [
      "Language models don't read letters or whole words; they read tokens, which are frequent pieces of text. Each token has a number (an id), and the model works only with those numbers.",
      "Byte-pair encoding (BPE) builds the token list from example text: start with single characters, then repeatedly merge the most frequent adjacent pair into a new token. Common words end up as one token; rare words are split into several smaller pieces.",
      "This is why token counts, not word counts, decide how much text fits in a model's context window and what an API call costs, and why text in languages poorly represented in the training data often needs more tokens.",
    ],
    experiment: [
      "Drag the merges slider to 0: every letter is its own token. Increase it and watch words join up.",
      "Type a word that appears in the training text (\"reader\") and one that doesn't (\"zebra\"). Compare their token counts.",
      "Open \"The training text and the merges\" and find the merge that created \"the\".",
    ],
    failure: "A tokenizer trained on one kind of text handles other text poorly: words it never saw shatter into many tiny tokens. Text then costs more and fits less in the context window, and the model sees fragments instead of familiar units.",
    recovery: "Real systems train tokenizers on large, varied text (many languages and domains) and fall back to bytes so any input can still be encoded. When choosing a model for a particular language or domain, compare token counts on your own sample text.",
    quiz: [
      { id: "tk1", prompt: "What does BPE merge at each step?", options: ["The two longest words", "The most frequent adjacent pair of symbols", "Every vowel with the next consonant", "Random pairs of letters"], answer: 1, explain: "BPE counts adjacent symbol pairs in the training text and merges the most frequent one." },
      { id: "tk2", prompt: "Why might a rare word use more tokens than a common one?", options: ["Rare words are always longer", "No merges were learned for its letter combinations", "Models refuse rare words", "Tokens are assigned alphabetically"], answer: 1, explain: "Only frequent combinations become tokens, so an unfamiliar word falls back to smaller pieces." },
      { id: "tk3", prompt: "What does a model actually process?", options: ["Letters", "Token ids (numbers)", "Whole sentences as strings", "Words from a dictionary"], answer: 1, explain: "Text is converted to token ids before the model sees it." },
    ],
    interview: [
      { q: "Why do LLM APIs charge by tokens instead of words?", a: "The model's compute and context limit scale with the number of tokens it processes, and tokens are the unit it actually reads. Words vary too much in length and across languages to be a fair unit." },
      { q: "How can tokenization affect a multilingual application?", a: "Languages under-represented in the tokenizer's training data need more tokens for the same meaning, which raises cost, lowers how much fits in context, and can reduce quality. Measure token counts per language when choosing a model." },
    ],
    references: [
      { title: "Sennrich, Haddow and Birch (2016): Neural Machine Translation of Rare Words with Subword Units", url: "https://aclanthology.org/P16-1162/" },
    ],
    Interactive: lazy(() => import("./Tokenizer")),
  },
];

export const labById = (id: string) => LABS.find((l) => l.id === id);
