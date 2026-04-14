const CHALLENGES = [
  // ===================== SOFTWARE SYSTEM DESIGN =====================
  {
    id: "ssd-1",
    domain: "software",
    difficulty: "easy",
    title: "URL Shortener",
    description: "Design a URL shortening service like bit.ly.",
    constraints: [
      "Handle 100M new URLs per month",
      "Redirects should be < 50ms latency",
      "URLs should expire after a configurable TTL",
      "Analytics: track click count per URL"
    ],
    hints: [
      "Think about the encoding scheme for short URLs",
      "How do you avoid collisions?",
      "What data store is best for key-value lookups?"
    ],
    referenceSolution: {
      summary: "Use a base62-encoded auto-incrementing ID or hash-based approach with a key-value store for fast lookups. A caching layer handles the read-heavy workload, while analytics are processed asynchronously to keep redirect latency under 50ms. TTL expiration is managed by a background cleanup job that periodically scans and purges expired entries.",
      diagram: [
        "┌──────────┐     ┌───────────────┐     ┌──────────────────┐",
        "│  Client   │────>│  API Gateway   │────>│  App Server       │",
        "│ (Browser) │<────│ (Rate Limit)   │<────│ (Short Code Gen)  │",
        "└──────────┘     └───────────────┘     └────────┬─────────┘",
        "                                                │",
        "                        ┌───────────────────────┼───────────────┐",
        "                        │                       │               │",
        "                        v                       v               v",
        "                 ┌─────────────┐     ┌──────────────┐  ┌──────────────┐",
        "                 │ Cache Layer  │     │  Key-Value   │  │ Relational DB │",
        "                 │  (Redis)     │     │  Store       │  │ (PostgreSQL)  │",
        "                 │ Hot URLs     │     │ (DynamoDB)   │  │ Metadata,     │",
        "                 └─────────────┘     │ code -> URL  │  │ Analytics,    │",
        "                                     └──────────────┘  │ Expiry        │",
        "                                                       └───────┬──────┘",
        "                                                               │",
        "                        ┌──────────────────────────────────────┘",
        "                        v",
        "                 ┌──────────────┐     ┌──────────────────┐",
        "                 │ Analytics    │<────│ Message Queue     │",
        "                 │ Worker       │     │ (Click Events)    │",
        "                 └──────────────┘     └──────────────────┘"
      ].join("\n"),
      components: [
        { title: "API Gateway", detail: "Serves as the single entry point for all client requests, handling rate limiting and authentication. It shields backend services from direct exposure and can enforce per-client quotas to prevent abuse. This layer also terminates TLS and routes requests to the appropriate backend service." },
        { title: "Application Server", detail: "Generates short codes using base62 encoding of an auto-incrementing counter or hash, and validates incoming long URLs. It is stateless and horizontally scalable behind the API gateway. Each instance can independently generate codes if counter ranges are pre-allocated in batches." },
        { title: "Key-Value Store (Redis/DynamoDB)", detail: "Provides the primary mapping from short code to long URL, optimized for sub-millisecond key lookups. DynamoDB offers managed scaling and durability, while Redis can serve as a faster but volatile alternative. The read-heavy nature of the workload (100:1 read/write) makes this the critical path for performance." },
        { title: "Relational DB (PostgreSQL)", detail: "Stores URL metadata including creation time, expiry TTL, owner information, and analytics counters. It serves as the durable source of truth that survives cache or key-value store failures. Indexed on expiry timestamp to support efficient cleanup queries." },
        { title: "Cache Layer (Redis)", detail: "Caches the most frequently accessed URLs to achieve sub-10ms redirect latency. Uses an LRU eviction policy to keep the hottest URLs in memory without manual management. A small cache can handle a disproportionate share of traffic due to the power-law distribution of URL popularity." }
      ],
      keyDecisions: [
        { title: "Base62 Counter Encoding", detail: "An auto-incrementing counter encoded in base62 (a-z, A-Z, 0-9) produces short, unique codes without collision risk or retry logic. This is simpler and more predictable than hash-based approaches, though it requires a coordination point for counter allocation. Counter ranges can be pre-allocated to app server instances to reduce contention." },
        { title: "Read-Optimized Architecture", detail: "With a 100:1 read-to-write ratio, the system is designed to prioritize redirect speed using multi-layer caching. Writes (new URL creation) can tolerate slightly higher latency since they are infrequent by comparison. This asymmetry drives the decision to invest in cache infrastructure over write optimization." },
        { title: "Background TTL Cleanup", detail: "Expired URLs are purged by a periodic background job that scans expiry timestamps rather than checking TTL on every read. This avoids adding latency to the critical redirect path and amortizes cleanup cost across batch operations. Expired URLs that are accessed before cleanup simply return a 410 Gone response." },
        { title: "Async Analytics Pipeline", detail: "Click events are written to a message queue and processed in batch rather than updating counters synchronously during redirects. This keeps redirect latency low and decouples the analytics workload from the serving path. Batch processing also enables richer analytics like time-series breakdowns without impacting the hot path." }
      ],
      tradeoffs: [
        { title: "Hash-Based vs. Counter-Based Codes", detail: "Hash-based codes are stateless and can be generated independently on any node, but they risk collisions that require detection and retry logic. Counter-based codes are guaranteed unique but require a centralized or partitioned counter, introducing a coordination point. Counter-based is preferred at this scale because collision handling adds unpredictable latency." },
        { title: "Pre-Generating Code Batches", detail: "Pre-generating codes in batches reduces per-request latency by eliminating the counter-increment step from the hot path. However, it adds complexity around batch management, unused code tracking, and recovery if a server crashes with an unfinished batch. The trade is worthwhile for high-throughput scenarios where consistent latency matters." },
        { title: "Inline vs. Async Analytics", detail: "Recording analytics inline with each redirect is architecturally simpler and provides real-time accuracy, but it adds write latency to every redirect. Async processing via a queue introduces eventual consistency in analytics but keeps the redirect path fast. For a URL shortener, users tolerate analytics being a few minutes delayed but not slow redirects." }
      ]
    }
  },
  {
    id: "ssd-2",
    domain: "software",
    difficulty: "easy",
    title: "Paste Bin Service",
    description: "Design a text paste sharing service (like Pastebin) where users can share code snippets or text.",
    constraints: [
      "Support pastes up to 10MB",
      "Pastes can be public or private (via secret link)",
      "Syntax highlighting for common languages",
      "Pastes expire after configurable duration"
    ],
    hints: [
      "Where do you store the actual paste content vs. metadata?",
      "How do you generate unique, non-guessable URLs for private pastes?",
      "Think about content delivery for global users"
    ],
    referenceSolution: {
      summary: "Store metadata in a relational database and paste content in object storage (S3) for cost-effective scalability. Private pastes use cryptographically random UUIDs as their URL slugs, making them effectively unguessable. A CDN layer serves popular public pastes globally, while a cleanup service handles expiration.",
      diagram: [
        "┌──────────┐     ┌───────────────────┐     ┌──────────────────┐",
        "│  Client   │────>│  Load Balancer     │────>│  App Server       │",
        "│ (Browser) │<────│                    │<────│ (CRUD + Auth)     │",
        "└──────────┘     └───────────────────┘     └────────┬─────────┘",
        "     ^                                              │",
        "     │                          ┌───────────────────┼──────────────┐",
        "     │                          │                   │              │",
        "     │                          v                   v              v",
        "     │                   ┌─────────────┐  ┌──────────────┐ ┌────────────┐",
        "     │                   │  Object      │  │ Relational   │ │  CDN       │",
        "     │                   │  Storage     │  │ DB           │ │ (Popular   │",
        "     │                   │  (S3)        │  │ (Metadata,   │ │  Pastes)   │",
        "     │                   │  Paste       │  │  Expiry,     │ └────────────┘",
        "     │                   │  Content     │  │  Visibility) │",
        "     │                   └─────────────┘  └──────────────┘",
        "     │                                           │",
        "     │                                           v",
        "     │                                    ┌──────────────┐",
        "     └────────────────────────────────────│ Cleanup      │",
        "           (syntax highlight client-side) │ Service      │",
        "                                          └──────────────┘"
      ].join("\n"),
      components: [
        { title: "Application Server", detail: "Handles all CRUD operations for pastes including creation, retrieval, and deletion. It validates paste content, generates unique IDs, uploads content to S3, and stores metadata in the database. Stateless design allows horizontal scaling behind a load balancer." },
        { title: "Object Storage (S3)", detail: "Stores the actual paste content separately from metadata, providing cheap and virtually unlimited storage for text blobs up to 10MB. S3 is chosen because it scales effortlessly and costs a fraction of database storage per GB. Content is keyed by paste ID for direct retrieval." },
        { title: "Relational DB", detail: "Stores paste metadata including title, language, creation time, expiry timestamp, visibility setting, and view count. Keeping metadata separate from content allows fast queries for listing, searching, and expiration scanning without loading large text blobs. PostgreSQL provides ACID guarantees for metadata consistency." },
        { title: "CDN", detail: "Caches and serves popular public pastes from edge locations worldwide, reducing latency for global users. The CDN is configured to respect cache-control headers set by the app server based on paste TTL. Private pastes bypass the CDN to avoid leaking content through cache." },
        { title: "Cleanup Service", detail: "Runs periodically to scan for pastes past their expiry timestamp and deletes both the metadata record and the S3 object. It processes deletions in batches to avoid overwhelming the database or S3 with delete requests. A dead-letter mechanism handles failed deletions for retry." }
      ],
      keyDecisions: [
        { title: "Separate Content from Metadata", detail: "Blob storage is dramatically cheaper and scales better than storing large text in a relational database. A 10MB paste in PostgreSQL would bloat tables, slow backups, and waste expensive IOPS. S3 handles arbitrarily large objects with built-in durability (99.999999999%) at pennies per GB." },
        { title: "UUID-Based Private Paste URLs", detail: "Private pastes use 128-bit UUIDs (v4) as their URL slug, providing 2^122 bits of randomness which is computationally infeasible to guess or enumerate. This avoids the need for authentication or access control on private pastes while still keeping them secret. The tradeoff is that anyone with the link can access the paste." },
        { title: "Client-Side Syntax Highlighting", detail: "Syntax highlighting is performed in the browser using a library like Prism.js or highlight.js, keeping server CPU usage low. This offloads rendering work to the client and avoids caching issues with pre-rendered HTML. The server only needs to store the raw text and the language identifier." },
        { title: "Rate Limiting Per IP", detail: "IP-based rate limiting prevents abuse scenarios like automated paste-bombing or scraping. Limits are set generously for normal use (e.g., 10 pastes per minute) but block automated flooding. This simple approach avoids requiring user accounts while still providing basic abuse prevention." }
      ],
      tradeoffs: [
        { title: "Client-Side vs. Server-Side Highlighting", detail: "Client-side highlighting eliminates server rendering cost and simplifies caching since only raw text is stored and served. However, it increases page load time on slow devices and requires JavaScript, meaning the paste is unstyled without JS. Server-side rendering would provide instant styled content but adds CPU cost proportional to traffic." },
        { title: "S3 Network Hop vs. Database Storage", detail: "Storing content in S3 adds a network round-trip compared to reading directly from the database, typically adding 10-50ms to retrieval time. However, S3 scales horizontally without database load concerns and costs roughly 10x less per GB than database storage. For a text-sharing service where content varies wildly in size, the scalability advantage outweighs the latency cost." },
        { title: "Eager vs. Lazy Expiration", detail: "Eager deletion (background job) keeps storage clean and costs predictable but requires a continuously running cleanup process. Lazy deletion (check TTL on read) is simpler and requires no background process, but expired content lingers in storage consuming space. The hybrid approach of lazy reads plus periodic eager cleanup provides the best balance." }
      ]
    }
  },
  {
    id: "ssd-3",
    domain: "software",
    difficulty: "medium",
    title: "Chat Application",
    description: "Design a real-time chat application supporting 1-on-1 and group messaging.",
    constraints: [
      "Support 10M concurrent users",
      "Messages delivered in < 500ms",
      "Message history must be persistent and searchable",
      "Support read receipts and typing indicators",
      "Handle users on multiple devices simultaneously"
    ],
    hints: [
      "How do you maintain persistent connections at scale?",
      "Think about message ordering guarantees",
      "How do you handle offline users?"
    ],
    referenceSolution: {
      summary: "WebSocket connections through a gateway layer provide real-time bidirectional communication, while a pub/sub system handles message fan-out to all recipient devices. Messages are durably stored in Cassandra partitioned by conversation for efficient history retrieval, and a separate search index enables full-text search across message history.",
      diagram: [
        "┌──────────┐    ┌─────────────────┐    ┌──────────────────┐",
        "│  Client   │───>│  WebSocket       │───>│  Chat Service     │",
        "│ (Device)  │<───│  Gateway         │<───│ (Routing, Groups) │",
        "└──────────┘    └────────┬────────┘    └────────┬─────────┘",
        "                        │                       │",
        "                        │              ┌────────┴─────────┐",
        "                        │              │                  │",
        "                        v              v                  v",
        "               ┌──────────────┐ ┌───────────┐  ┌──────────────────┐",
        "               │  Presence     │ │ Pub/Sub   │  │  Message Store    │",
        "               │  Service      │ │ (Kafka /  │  │  (Cassandra)      │",
        "               │ (Online/      │ │  Redis    │  │  Partitioned by   │",
        "               │  Typing)      │ │  Streams) │  │  Conversation ID  │",
        "               └──────────────┘ └───────────┘  └──────────────────┘",
        "                                      │                  │",
        "                                      v                  v",
        "                              ┌──────────────┐  ┌──────────────────┐",
        "                              │  Push         │  │  Search Index     │",
        "                              │  Notification │  │  (Elasticsearch)  │",
        "                              │  (APNs/FCM)   │  │                   │",
        "                              └──────────────┘  └──────────────────┘"
      ].join("\n"),
      components: [
        { title: "WebSocket Gateway", detail: "Manages persistent WebSocket connections with one connection per user device, handling connection lifecycle, heartbeats, and reconnection. This layer is stateful by nature, so it maintains a connection registry mapping user IDs to their active gateway instances. It is the only component that directly communicates with clients, keeping the rest of the backend protocol-agnostic." },
        { title: "Chat Service", detail: "Handles core messaging logic including message routing, group membership management, and message validation. It determines which users should receive a message based on conversation membership and publishes to the appropriate pub/sub channels. This service is stateless and scales horizontally behind a load balancer." },
        { title: "Pub/Sub System (Kafka/Redis Streams)", detail: "Provides the fan-out mechanism that delivers messages to all of a recipient's connected devices across multiple gateway instances. Kafka ensures durable, ordered delivery even if a gateway temporarily disconnects, while Redis Streams offer lower latency for ephemeral data like typing indicators. The pub/sub layer decouples message production from delivery." },
        { title: "Message Store (Cassandra)", detail: "Stores all messages in an append-only fashion, partitioned by conversation ID for efficient retrieval of chat history. Cassandra is chosen for its excellent write throughput and time-series-friendly data model where messages are naturally ordered by timestamp within a partition. Replication factor of 3 ensures durability across data center failures." },
        { title: "Presence Service", detail: "Tracks which users are online, their active device(s), and ephemeral state like typing indicators. It uses Redis for sub-millisecond status lookups and publishes presence changes to interested parties. Typing indicators flow through this service but are not persisted since they are transient signals." },
        { title: "Push Notification Service", detail: "Delivers messages to offline users via platform-specific push notifications (APNs for iOS, FCM for Android). It monitors the presence service to detect when a recipient has no active connections and triggers push delivery after a brief delay. This ensures users receive timely notifications without being spammed during active conversations." },
        { title: "Search Index (Elasticsearch)", detail: "Provides full-text search across message history, asynchronously indexed from Cassandra via a change data capture pipeline. Users can search their conversation history by keywords, with results scoped to conversations they are members of. The async indexing means search results may lag a few seconds behind real-time messages." }
      ],
      keyDecisions: [
        { title: "WebSockets with Long-Polling Fallback", detail: "WebSockets provide true bidirectional real-time communication with minimal overhead per message, which is ideal for chat. Long-polling serves as a fallback for environments where WebSockets are blocked (corporate proxies, older networks). This dual approach ensures universal connectivity while optimizing for the common case." },
        { title: "Per-Device Connection Registry", detail: "Each device gets its own WebSocket connection, and the server maintains a registry mapping each user to their set of active device connections. This enables multi-device support where a message is delivered to all of a user's devices simultaneously. The registry is stored in Redis for fast lookup and automatic cleanup via TTL on connection heartbeats." },
        { title: "Server Timestamp Ordering", detail: "Messages are assigned a server timestamp plus a sequence number upon receipt to establish a global ordering within each conversation. Client-local timestamps are unreliable due to clock skew, so the server acts as the authoritative source of message order. The sequence number breaks ties when multiple messages arrive within the same millisecond." },
        { title: "Redis-Backed Unread Counts", detail: "Unread message counts per user per conversation are maintained as Redis counters that are atomically incremented on message delivery and reset on read. This avoids expensive count queries against the message store on every app open or conversation switch. The counters are eventually consistent but accurate enough for the UX requirement." },
        { title: "Ephemeral Typing Indicators", detail: "Typing indicators are published through the pub/sub system but never persisted to any durable store, since they are inherently transient and lose meaning within seconds. This reduces write load on the storage layer and simplifies the data model. Indicators automatically expire if not refreshed within a few seconds." }
      ],
      tradeoffs: [
        { title: "WebSocket Statefulness vs. Horizontal Scaling", detail: "WebSocket connections are inherently stateful, which complicates horizontal scaling since a message must be routed to the specific gateway holding the recipient's connection. This is addressed with a connection registry and pub/sub fan-out, but adds architectural complexity compared to stateless HTTP. The real-time delivery requirement makes this complexity unavoidable." },
        { title: "Cassandra Write Speed vs. Search Capability", detail: "Cassandra provides excellent write throughput and natural time-ordering but lacks full-text search capabilities. A separate Elasticsearch index fills this gap but introduces data duplication and eventual consistency between the two stores. This dual-store approach is standard for chat systems where both write performance and search are critical." },
        { title: "At-Least-Once vs. Exactly-Once Delivery", detail: "Exactly-once message delivery in a distributed system requires expensive two-phase protocols or transactional guarantees that significantly impact latency and throughput. Most chat applications settle for at-least-once delivery combined with client-side deduplication using message IDs. Users never notice occasional duplicate suppression, but they would notice the latency cost of exactly-once." }
      ]
    }
  },
  {
    id: "ssd-4",
    domain: "software",
    difficulty: "medium",
    title: "Rate Limiter",
    description: "Design a distributed rate limiting service that can be used by multiple backend services.",
    constraints: [
      "Support multiple rate limiting strategies (fixed window, sliding window, token bucket)",
      "Sub-millisecond decision latency",
      "Must work across multiple data centers",
      "Handle 1M+ requests/second",
      "Graceful degradation if the rate limiter itself goes down"
    ],
    hints: [
      "Where does the rate limiting state live?",
      "How do you synchronize counters across data centers?",
      "What happens if the rate limiter is unavailable — fail open or fail closed?"
    ],
    referenceSolution: {
      summary: "Redis-based counters with local in-memory caches for hot paths enable sub-millisecond decisions for the vast majority of requests. The token bucket algorithm serves as the default strategy, providing smooth rate limiting that tolerates short bursts while enforcing long-term averages. Cross-datacenter synchronization happens asynchronously, accepting slight over-limit risk for dramatically lower latency.",
      diagram: [
        "┌──────────────┐    ┌─────────────────────────────────────┐",
        "│  Backend      │    │         Rate Limiter SDK             │",
        "│  Service      │───>│  ┌────────────┐  ┌──────────────┐  │",
        "│  (Caller)     │<───│  │ Local Cache │  │ Strategy     │  │",
        "│               │    │  │ (In-Memory) │  │ Engine       │  │",
        "└──────────────┘    │  └──────┬─────┘  └──────────────┘  │",
        "                    └─────────┼───────────────────────────┘",
        "                              │ (periodic sync)",
        "                              v",
        "                    ┌──────────────────┐    ┌──────────────────┐",
        "                    │  Redis Cluster    │───>│  Config Service   │",
        "                    │  (Counters,       │    │  (Rules per       │",
        "                    │   Atomic Ops,     │    │   API/Client)     │",
        "                    │   Lua Scripts)    │    └──────────────────┘",
        "                    └────────┬─────────┘",
        "                             │ (async replication)",
        "                             v",
        "                    ┌──────────────────┐    ┌──────────────────┐",
        "                    │  Redis Cluster    │    │  Monitoring       │",
        "                    │  (Data Center 2)  │    │  Dashboard        │",
        "                    └──────────────────┘    └──────────────────┘"
      ].join("\n"),
      components: [
        { title: "Rate Limiter Library (Client SDK)", detail: "An embedded library within each backend service that handles rate limit decisions locally using an in-memory cache of recent counters. The local cache serves most requests without any network call, achieving sub-millisecond latency. It periodically syncs with Redis to reconcile counts and pull updated configuration." },
        { title: "Redis Cluster", detail: "Provides the centralized counter storage using atomic increment operations and Lua scripts for check-and-increment patterns. Redis is chosen for its single-digit microsecond operation latency and built-in support for TTL-based key expiration that naturally resets rate windows. The cluster mode provides horizontal scaling across multiple shards." },
        { title: "Configuration Service", detail: "Stores and serves rate limiting rules defined per API endpoint, client ID, or any combination thereof. Rules specify the algorithm (token bucket, sliding window, etc.), rate, burst size, and window duration. Configuration changes propagate to all SDK instances within seconds via polling or pub/sub notification." },
        { title: "Sync Layer", detail: "Handles asynchronous cross-datacenter counter synchronization so that global rate limits are approximately enforced without synchronous cross-DC calls. It batches counter updates and replicates them at configurable intervals, accepting that a user could briefly exceed their global limit. This eventual consistency is acceptable for rate limiting since exact precision is rarely required." },
        { title: "Monitoring Dashboard", detail: "Tracks rate limit hits, allowed vs. rejected request ratios, and false positive rates per API and client. This visibility is critical for tuning rate limits and detecting both abuse patterns and overly aggressive limits that harm legitimate users. It also monitors the health of the rate limiter infrastructure itself." }
      ],
      keyDecisions: [
        { title: "Token Bucket as Default Algorithm", detail: "Token bucket provides smooth rate limiting that naturally allows short bursts while enforcing a long-term average rate, making it the best general-purpose choice. It is simple to implement with a counter and a timestamp, requiring only two values per rate limit key. Clients can configure alternative strategies (fixed window, sliding window) when burst tolerance is undesirable." },
        { title: "Local Cache with Periodic Sync", detail: "The local in-memory cache in each SDK instance absorbs the vast majority of rate limit checks without any network round-trip, achieving sub-millisecond latency. Counters are periodically flushed to Redis to maintain approximate global accuracy. This approach trades exact precision for dramatically better latency and availability." },
        { title: "Fail-Open Policy", detail: "When Redis is unreachable, the rate limiter allows all traffic through rather than blocking it, preventing the rate limiter itself from becoming a cause of outages. A cascading failure where rate limiter downtime causes service-wide rejection is far worse than temporarily allowing excess traffic. Monitoring alerts on fail-open mode so operators can respond quickly." },
        { title: "Granular Rules (API Key + Endpoint)", detail: "Rate limits are defined per API key combined with endpoint path, enabling fine-grained control such as stricter limits on expensive operations and relaxed limits on read-only endpoints. This granularity prevents a client from consuming their entire quota on one endpoint while being blocked from others. Rules support hierarchical overrides for specific clients or tiers." },
        { title: "Lua Scripts for Atomicity", detail: "Redis Lua scripts execute the check-and-increment operation atomically on the server side, preventing race conditions between the read and write of a counter. Without atomic operations, concurrent requests could both read the same counter value and both be allowed, exceeding the limit. The Lua script approach is faster than Redis transactions (MULTI/EXEC) for this use case." }
      ],
      tradeoffs: [
        { title: "Approximate vs. Exact Counters", detail: "Local caching means counters are approximate, potentially allowing 5-10% over-limit traffic during sync intervals. This is acceptable for rate limiting where the goal is abuse prevention, not precise metering. For billing or quota enforcement where exactness matters, a synchronous Redis check on every request would be necessary at the cost of higher latency." },
        { title: "Fail-Open vs. Fail-Closed", detail: "Fail-open prevents the rate limiter from causing cascading service outages, which is the right default for most applications. However, it does leave the system vulnerable to abuse during Redis downtime, which could be exploited by attackers. For security-critical endpoints (login, payment), a separate fail-closed limiter with a local-only fallback may be warranted." },
        { title: "Cross-DC Eventual Consistency", detail: "Asynchronous counter sync means a user could slightly exceed their global limit by hitting different data centers simultaneously. Synchronous cross-DC coordination would provide exact global limits but adds 50-200ms of latency per request, which is unacceptable for a sub-millisecond system. The slight over-limit risk is an acceptable tradeoff for the vast majority of rate limiting use cases." },
        { title: "Fixed Window vs. Sliding Window", detail: "Fixed window is the simplest algorithm with the lowest computational cost, requiring only a single counter per window. However, it suffers from the boundary burst problem where a client can send 2x the limit by clustering requests around a window boundary. Sliding window eliminates this issue but requires tracking individual request timestamps, consuming more memory and CPU." }
      ]
    }
  },
  {
    id: "ssd-5",
    domain: "software",
    difficulty: "hard",
    title: "Distributed Task Scheduler",
    description: "Design a system that schedules and executes millions of tasks (jobs) reliably, with support for cron-like scheduling, retries, and priorities.",
    constraints: [
      "Handle 10M scheduled tasks",
      "Support one-time and recurring (cron) schedules",
      "At-least-once execution guarantee",
      "Task priorities (critical, high, normal, low)",
      "Tasks must not be lost even if nodes crash",
      "Execution latency within 1 second of scheduled time"
    ],
    hints: [
      "How do you partition tasks across workers?",
      "How do you detect and recover from worker failures?",
      "Think about clock skew in a distributed environment"
    ],
    referenceSolution: {
      summary: "A multi-tier architecture separates durable task storage from a time-aware scheduler that feeds a priority-ordered ready queue consumed by a self-scaling worker pool. The scheduler uses leader election to avoid double-scheduling, while workers use lease-based locking to claim tasks with automatic re-queuing on lease expiry, providing at-least-once execution guarantees. Idempotency keys on tasks ensure that duplicate execution is safe.",
      diagram: [
        "┌──────────────┐     ┌──────────────────┐     ┌──────────────────────┐",
        "│  Task API     │────>│  Task Store       │     │  Cron Expander        │",
        "│  (Submit /    │     │  (PostgreSQL /    │<────│  (Cron -> Next        │",
        "│   Cancel)     │     │   Cassandra)      │     │   Execution Time)     │",
        "└──────────────┘     └────────┬─────────┘     └──────────────────────┘",
        "                              │",
        "                              v",
        "                    ┌──────────────────┐",
        "                    │  Scheduler        │  (Leader-elected,",
        "                    │  Service          │   scans for due tasks)",
        "                    └────────┬─────────┘",
        "                             │",
        "                             v",
        "                    ┌──────────────────┐",
        "                    │  Ready Queue      │  (Redis Sorted Set",
        "                    │  (Priority +      │   keyed by priority",
        "                    │   Scheduled Time) │   + scheduled_time)",
        "                    └────────┬─────────┘",
        "                             │",
        "              ┌──────────────┼──────────────┐",
        "              v              v              v",
        "     ┌──────────────┐┌──────────────┐┌──────────────┐",
        "     │   Worker 1   ││   Worker 2   ││   Worker N   │",
        "     │ (Lease-based ││ (Pull tasks, ││              │",
        "     │  locking)    ││  execute)    ││              │",
        "     └──────────────┘└──────────────┘└──────────────┘",
        "              │",
        "              v (on max retry failure)",
        "     ┌──────────────────┐    ┌──────────────────┐",
        "     │  Dead Letter     │    │  Health Monitor   │",
        "     │  Queue           │    │  (Reassign stuck  │",
        "     └──────────────────┘    │   tasks)          │",
        "                             └──────────────────┘"
      ].join("\n"),
      components: [
        { title: "Task Store (PostgreSQL/Cassandra)", detail: "Provides durable storage for all task definitions including schedule, payload, priority, retry policy, and execution history. This is the source of truth that survives any component failure, ensuring tasks are never lost. PostgreSQL is preferred for moderate scale due to its strong consistency and query flexibility, while Cassandra suits higher volumes." },
        { title: "Scheduler Service", detail: "Continuously scans the task store for tasks due within the next N seconds and pushes them into the ready queue. It runs on multiple nodes with leader election so that only one instance is actively scheduling at a time, preventing duplicate task injection. Follower instances stand by for instant failover if the leader goes down." },
        { title: "Ready Queue (Redis Sorted Set / Kafka)", detail: "Holds tasks that are ready for execution, ordered by a composite score of priority and scheduled time. Redis sorted sets enable O(log N) insertion and O(1) retrieval of the highest-priority due task. This queue decouples scheduling from execution, allowing workers to pull tasks at their own pace." },
        { title: "Worker Pool", detail: "A fleet of stateless worker processes that pull tasks from the ready queue, execute them, and report results back to the task store. Workers use lease-based locking to claim tasks for a configurable duration, extending the lease during long-running work. The pool auto-scales based on queue depth to handle load spikes." },
        { title: "Dead Letter Queue", detail: "Captures tasks that have failed after exhausting their maximum retry count, preserving them with full error context for manual investigation. This prevents permanently failing tasks from blocking the system while ensuring they are not silently dropped. Operations teams monitor the DLQ for patterns indicating systemic issues." },
        { title: "Cron Expander", detail: "Translates cron expressions into concrete next-execution timestamps, updating the task store each time a recurring task completes. It handles edge cases like DST transitions, leap years, and timezone-aware scheduling. The expansion happens lazily (only compute the next execution, not all future ones) to avoid storing unbounded future entries." },
        { title: "Health Monitor", detail: "Detects worker failures by monitoring lease expirations and heartbeat timeouts, re-queuing tasks from crashed workers. It also tracks overall system health metrics like queue depth, execution latency, and retry rates. This component is critical for the at-least-once guarantee since it recovers tasks from failed workers." }
      ],
      keyDecisions: [
        { title: "Priority-Aware Sorted Set", detail: "Redis sorted sets keyed by a composite score of (priority_bucket * 10^12 + scheduled_timestamp) enable efficient retrieval of the highest-priority, earliest-due task in O(log N) time. This single data structure naturally handles both priority ordering and time-based scheduling without separate queues. The numeric score encoding ensures critical tasks always precede normal ones regardless of scheduling time." },
        { title: "Lease-Based Task Locking", detail: "Workers claim tasks by setting a lease with an expiration time rather than permanently dequeuing them. If a worker crashes or hangs, the lease expires and the task automatically becomes available for another worker. This mechanism provides at-least-once execution without requiring complex distributed consensus." },
        { title: "Automatic Re-Queue on Lease Expiry", detail: "When a lease expires without the worker reporting completion, the health monitor moves the task back to the ready queue with an incremented retry counter. This ensures no task is permanently lost due to worker failures, network partitions, or process crashes. The retry counter prevents infinite loops by routing to the DLQ after max retries." },
        { title: "Idempotency Keys on Tasks", detail: "Every task carries a unique idempotency key that downstream systems use to detect and skip duplicate execution. Since at-least-once delivery means occasional duplicates are possible, idempotency is the safety net that prevents side effects from being applied twice. This pushes the deduplication responsibility to the task implementation, which has the domain knowledge to do it correctly." },
        { title: "Leader-Elected Scheduler", detail: "Running the scheduler with leader election ensures exactly one instance pushes tasks to the ready queue at any time, preventing double-scheduling that would cause duplicate execution. Followers continuously monitor the leader via heartbeats and can assume leadership within seconds of a failure. This is simpler than consensus-based deduplication across multiple active schedulers." }
      ],
      tradeoffs: [
        { title: "Pull-Based vs. Push-Based Workers", detail: "Pull-based workers request tasks when they have capacity, which naturally load-balances across workers of varying speed and prevents overwhelm. Push-based assignment achieves lower latency since tasks are dispatched immediately but requires knowledge of worker capacity and risks overloading slow workers. Pull-based is preferred here because self-balancing simplifies the system and the 1-second latency budget is generous enough." },
        { title: "At-Least-Once vs. Exactly-Once", detail: "At-least-once delivery is dramatically simpler to implement than exactly-once, requiring only lease-based locking rather than distributed transactions. The cost is that task implementations must be idempotent, which is achievable for most workloads with idempotency keys. Exactly-once would require two-phase commit between the queue and the task execution, adding latency and failure modes." },
        { title: "Single Sorted Set Bottleneck", detail: "A single Redis sorted set provides simple, correct ordering but becomes a bottleneck at extreme scale as all workers contend for the same key. Partitioning by priority level or tenant creates multiple queues that scale independently but complicates cross-partition priority ordering. The single-set approach works up to roughly 100K tasks/second before partitioning becomes necessary." },
        { title: "Leader Election Failover Delay", detail: "During leader failover (typically 5-15 seconds), no new tasks are being pushed to the ready queue, creating a brief scheduling blackout. Tasks already in the ready queue continue to execute normally, so only newly-due tasks are delayed. This is acceptable because the 1-second latency SLA applies to steady-state, and brief failover delays during rare leader failures are operationally tolerable." }
      ]
    }
  },
  {
    id: "ssd-6",
    domain: "software",
    difficulty: "hard",
    title: "Search Autocomplete System",
    description: "Design a typeahead/autocomplete system for a search engine that suggests queries as the user types.",
    constraints: [
      "Suggestions appear within 100ms of keystroke",
      "Personalized suggestions based on user history",
      "Trending/popular queries weighted higher",
      "Support 500M daily active users",
      "Handle typos and fuzzy matching"
    ],
    hints: [
      "What data structure is efficient for prefix lookups?",
      "How do you rank suggestions?",
      "How do you update popularity scores without rebuilding everything?"
    ],
    referenceSolution: {
      summary: "A trie-based prefix index pre-computes the top-K suggestions at each node and serves them from edge caches for sub-100ms response times. Popularity scores are updated hourly via a batch data pipeline that aggregates search logs, while a personalization layer re-ranks global suggestions based on individual user history. Fuzzy matching handles typos by falling back to edit-distance correction when exact prefix matches yield insufficient results.",
      diagram: [
        "┌──────────┐     ┌───────────────┐     ┌──────────────────────┐",
        "│  Client   │────>│  CDN / Edge    │────>│  Autocomplete        │",
        "│ (Browser) │<────│  Cache         │<────│  Service             │",
        "└──────────┘     │ (Top prefixes) │     └────────┬─────────────┘",
        "                 └───────────────┘              │",
        "                                     ┌──────────┼──────────────┐",
        "                                     │          │              │",
        "                                     v          v              v",
        "                              ┌───────────┐┌──────────┐┌─────────────┐",
        "                              │ Trie Index ││Personaliz││ Fuzzy       │",
        "                              │ (In-Memory ││-ation    ││ Matcher     │",
        "                              │  Top-K per ││Store     ││ (Edit       │",
        "                              │  Node)     ││(Redis)   ││  Distance)  │",
        "                              └─────┬─────┘└──────────┘└─────────────┘",
        "                                    │",
        "                                    │ (hourly rebuild)",
        "                                    │",
        "                              ┌─────┴──────────┐",
        "                              │  Data Pipeline  │",
        "                              │  (Spark/Flink)  │",
        "                              │  Aggregates     │",
        "                              │  Search Logs    │",
        "                              └────────────────┘",
        "                                    ^",
        "                                    │",
        "                              ┌─────┴──────────┐",
        "                              │  Search Logs    │",
        "                              │  (Sampled 1-10%)│",
        "                              └────────────────┘"
      ].join("\n"),
      components: [
        { title: "Trie Index", detail: "An in-memory prefix tree where each node stores the top-K (typically 10) most popular completions for that prefix, pre-computed during the build phase. This avoids real-time ranking for the majority of queries since common prefixes (first 3-4 characters) cover most user inputs. The trie is rebuilt hourly from updated frequency data and swapped in atomically." },
        { title: "Edge Cache / CDN", detail: "Caches autocomplete results for the most common prefixes (top 3-4 characters), which represent a small key space but cover the majority of requests. A prefix like \\\"how\\\" has the same suggestions for all users (before personalization), making it highly cacheable. This layer absorbs 70-80% of traffic, keeping backend load manageable even at 500M DAU." },
        { title: "Ranking Service", detail: "Scores and ranks suggestion candidates by combining popularity (query frequency), recency (recent trending boost), and personalization signals. The ranking formula is tunable and can incorporate domain-specific factors like geography or seasonality. For pre-computed trie suggestions, ranking happens at build time; for personalized results, it happens at request time as a re-ranking step." },
        { title: "Data Pipeline (Spark/Flink)", detail: "Aggregates sampled search logs to compute query frequency counts, trending scores, and seasonal patterns. Running on a 1-10% sample of search logs is statistically sufficient for frequency estimation while dramatically reducing processing cost. The pipeline outputs updated frequency tables that feed into the trie rebuilding process." },
        { title: "Personalization Store (Redis)", detail: "Maintains per-user data including recent search queries, clicked results, and topic preferences for real-time personalization. Redis provides the sub-millisecond lookups needed to personalize within the 100ms latency budget. Data is TTL-bounded (e.g., last 90 days) to keep storage manageable and suggestions relevant." },
        { title: "Fuzzy Matcher", detail: "Handles misspelled prefixes by computing edit-distance candidates when exact prefix lookups return fewer than the desired number of suggestions. It uses techniques like BK-trees or symmetric delete distance to efficiently find corrections within 1-2 edits. This is computationally expensive, so it only activates as a fallback, not for every request." }
      ],
      keyDecisions: [
        { title: "Pre-Computed Top-K Per Node", detail: "Storing the top-K suggestions at every trie node eliminates the need for real-time aggregation or sorting on each keystroke. This trades storage space (each node carries a small list) for consistent O(1) lookup latency at query time. The approach works because suggestion quality degrades gracefully with hourly freshness rather than requiring real-time accuracy." },
        { title: "Two-Tier Serving Architecture", detail: "The CDN handles short, common prefixes (1-4 characters) that are identical for all users, while application servers handle longer or rarer prefixes that require personalization. This split ensures that the most frequent requests never touch backend servers while still supporting the long tail. The CDN hit ratio for short prefixes typically exceeds 90%." },
        { title: "Hourly Batch Popularity Updates", detail: "Popularity scores are updated via batch processing every hour rather than in real-time, accepting that newly trending queries take up to an hour to appear in suggestions. Real-time updates would require a streaming pipeline and incremental trie updates, adding significant complexity. For most use cases, hourly freshness provides a good balance of relevance and simplicity." },
        { title: "Personalization as Re-Ranking Layer", detail: "Rather than building per-user tries (which would be prohibitively expensive), personalization is implemented as a lightweight re-ranking of the global top-K suggestions. The user's recent queries and preferences boost matching suggestions in the pre-computed list. This approach scales to billions of users since personalization data per user is small (a few KB in Redis)." },
        { title: "Sampled Log Processing", detail: "Processing 1-10% of search logs is statistically sufficient for accurate frequency estimation thanks to the large sample sizes at 500M DAU. This reduces pipeline costs by 10-100x compared to processing all logs while introducing negligible accuracy loss. Rare queries (long tail) may be slightly underrepresented, but they are unlikely to appear as top-K suggestions anyway." }
      ],
      tradeoffs: [
        { title: "Pre-Computed Freshness vs. Query Speed", detail: "Pre-computed results serve in microseconds but can be up to an hour stale, meaning a suddenly viral topic may not appear immediately. A hybrid approach could overlay a small real-time trending layer on top of the batch-computed trie. For most search engines, the hourly lag is acceptable because true viral trends are rare and users can still type the full query." },
        { title: "Trie Memory vs. Hash Map Simplicity", detail: "A trie uses more memory than a flat hash map because it stores the tree structure overhead, but it enables efficient prefix traversal that a hash map cannot provide. For autocomplete specifically, the ability to traverse from any prefix to its completions is essential. The memory overhead is manageable (a few GB for millions of unique queries) on modern servers." },
        { title: "Fuzzy Matching Cost vs. Coverage", detail: "Edit-distance fuzzy matching is computationally expensive, potentially requiring milliseconds per query compared to microseconds for exact prefix lookup. Limiting fuzzy matching to cases where exact prefix matches are insufficient keeps average latency low while still helping users who mistype. Aggressive fuzzy matching on every request would blow the 100ms latency budget." },
        { title: "Per-User History vs. Privacy", detail: "Storing user search history enables powerful personalization but creates privacy concerns and regulatory obligations (GDPR, CCPA). Users should be able to view, export, and delete their search history, and the system must support these operations efficiently. An alternative is session-only personalization that does not persist beyond the current session, trading quality for privacy." }
      ]
    }
  },
  {
    id: "ssd-7",
    domain: "software",
    difficulty: "medium",
    title: "Notification System",
    description: "Design a notification delivery system supporting push, email, SMS, and in-app notifications.",
    constraints: [
      "1B notifications per day",
      "Multiple channels per notification (push + email fallback)",
      "User preferences (opt-out per channel/type)",
      "Delivery guarantees — no duplicate notifications",
      "Rate limiting — don't spam users"
    ],
    hints: [
      "How do you handle channel failover?",
      "Think about notification priority and batching",
      "How do you deduplicate across retries?"
    ],
    referenceSolution: {
      summary: "An event-driven pipeline accepts notification requests, checks user preferences, routes to channel-specific delivery services, and deduplicates at each stage using idempotency keys. Priority queues separate critical notifications (OTP, security alerts) from transactional and marketing traffic, ensuring time-sensitive messages are never delayed by bulk sends. Non-urgent notifications are batched into digests to improve user experience and reduce delivery costs.",
      diagram: [
        "┌──────────────────┐     ┌──────────────────────────────────┐",
        "│  Internal         │────>│  Notification API                 │",
        "│  Services         │     │  (Accept + Validate)              │",
        "└──────────────────┘     └───────────┬────────────────────┘",
        "                                     │",
        "                                     v",
        "                          ┌──────────────────────┐",
        "                          │  Message Queue        │",
        "                          │  (Kafka, partitioned  │",
        "                          │   by user ID)         │",
        "                          └──────────┬───────────┘",
        "                                     │",
        "                                     v",
        "                          ┌──────────────────────┐    ┌─────────────┐",
        "                          │  Router /             │───>│ User Prefs  │",
        "                          │  Orchestrator         │    │ (Redis)     │",
        "                          │  (Preferences,        │    └─────────────┘",
        "                          │   Channel Selection)  │    ┌─────────────┐",
        "                          │                       │───>│ Dedup Store │",
        "                          └───┬──────┬──────┬────┘    │ (Redis+TTL) │",
        "                              │      │      │         └─────────────┘",
        "                   ┌──────────┘      │      └──────────┐",
        "                   v                 v                  v",
        "          ┌──────────────┐  ┌──────────────┐  ┌──────────────┐",
        "          │  Push Service│  │ Email Service │  │  SMS Service │",
        "          │  (APNs/FCM) │  │ (SES/SG)     │  │  (Twilio)   │",
        "          └──────────────┘  └──────────────┘  └──────────────┘",
        "                   │                 │                  │",
        "                   v                 v                  v",
        "          ┌─────────────────────────────────────────────────┐",
        "          │              Template Service                    │",
        "          │  (Renders content per channel + locale)          │",
        "          └─────────────────────────────────────────────────┘"
      ].join("\n"),
      components: [
        { title: "Notification API", detail: "Accepts notification requests from internal services with a standardized schema including recipient, notification type, priority, channel preferences, and template parameters. It validates the request, assigns an idempotency key, and publishes to the message queue. This is the single entry point that decouples notification producers from the delivery infrastructure." },
        { title: "Router/Orchestrator", detail: "The core decision-making component that checks user preferences, applies rate limiting, selects delivery channels, and manages the fallback chain. It reads from the preference store to determine which channels a user has opted into and respects quiet hours and frequency caps. The orchestrator also handles the fallback logic (e.g., try push first, fall back to email after 5 minutes if undelivered)." },
        { title: "Channel Services (Push, Email, SMS, In-App)", detail: "Separate services for each delivery channel, each encapsulating the integration with external providers (APNs/FCM for push, SES for email, Twilio for SMS). Channel services handle provider-specific formatting, rate limiting, retry logic, and delivery status tracking. Isolation between channels ensures that an outage in one provider does not affect other channels." },
        { title: "User Preference Store (Redis)", detail: "Caches user notification preferences including per-channel opt-in/out, per-notification-type settings, quiet hours, and frequency caps. Redis provides sub-millisecond lookups needed to check preferences for every notification without adding significant latency. Preferences are also persisted to a durable database, with Redis serving as the fast read cache." },
        { title: "Message Queue (Kafka)", detail: "Decouples notification ingestion from delivery processing, buffering traffic spikes without dropping messages. Partitioning by user ID ensures all notifications for a given user are processed in order, preventing out-of-order delivery. Kafka's durability guarantees that accepted notifications survive broker failures." },
        { title: "Dedup Store (Redis with TTL)", detail: "Tracks recently processed notification IDs with a configurable TTL window to detect and suppress duplicate deliveries during retries. Each notification is checked against this store before delivery, and the ID is written after successful send. The TTL window must be long enough to cover retry intervals but short enough to allow legitimate re-sends." },
        { title: "Template Service", detail: "Renders notification content into channel-appropriate formats (HTML for email, short text for SMS, structured payload for push) using templates with variable substitution. Templates support localization for multi-language delivery. Centralizing template rendering ensures consistent messaging across channels and makes content updates easy without code deployments." }
      ],
      keyDecisions: [
        { title: "Kafka Partitioned by User ID", detail: "Partitioning by user ID ensures that all notifications for a single user are processed sequentially, preventing race conditions in preference checks and rate limiting. This also enables per-user batching where multiple notifications can be merged into a digest. The tradeoff is that a single partition handles all messages for its user shard, limiting parallelism within that shard." },
        { title: "Idempotency Key Per Notification + Channel", detail: "Each notification-channel combination gets a unique idempotency key used for deduplication, ensuring a retry of a push notification does not also suppress the email version. The key is checked in Redis before delivery and recorded after successful send, with a TTL matching the maximum retry window. This approach is simple, fast, and handles the most common duplicate scenarios." },
        { title: "Priority Queue Separation", detail: "Critical notifications (OTP codes, security alerts) are routed to a dedicated high-priority queue processed with strict SLAs, while marketing and transactional notifications go to standard queues. This prevents a marketing campaign from delaying a user's password reset code. Three priority tiers (critical > transactional > marketing) provide sufficient granularity for most use cases." },
        { title: "Digest Batching for Non-Urgent", detail: "Low-priority notifications like social updates or marketing messages are batched into periodic digests rather than delivered individually. This dramatically reduces notification volume for users, improving engagement by avoiding notification fatigue. Batching windows are configurable per notification type (e.g., social updates every 30 minutes, marketing once daily)." },
        { title: "Fallback Chain with Configurable Delays", detail: "The system supports cascading channel fallback (push -> email -> SMS) with configurable delays between attempts, escalating to less preferred channels only when the primary channel fails or goes unacknowledged. The delay between channels (e.g., 5 minutes) gives the primary channel time to deliver before escalating. This maximizes delivery success while minimizing cross-channel spam." }
      ],
      tradeoffs: [
        { title: "Per-User Ordering vs. Throughput", detail: "Ordering by user ID ensures correct per-user behavior but limits parallelism since all notifications for a user shard go through one consumer. Global ordering would further limit throughput but is unnecessary since users only care about order within their own notification stream. The per-user approach provides 10-100x better throughput than global ordering while maintaining meaningful ordering guarantees." },
        { title: "Eager vs. Lazy Preference Checking", detail: "Checking preferences early in the pipeline (at the router) avoids unnecessary work downstream but means preference changes after the check but before delivery could cause incorrect behavior. Lazy checking at delivery time always uses the latest preferences but wastes work on notifications that will ultimately be suppressed. Early checking is preferred since preference changes during the few seconds of processing are extremely rare." },
        { title: "Dedup Window Length", detail: "A short dedup window (minutes) risks allowing duplicates from slow retries, while a long window (hours) risks suppressing legitimate re-sends like repeated OTP requests. The optimal window depends on the maximum retry duration and the minimum expected re-send interval. A 30-minute TTL is a reasonable default that covers most retry scenarios without blocking legitimate re-sends." },
        { title: "Batching Latency vs. User Experience", detail: "Batching non-urgent notifications into digests significantly reduces notification volume and improves user satisfaction, but it delays individual notification delivery by the batch window duration. For time-sensitive notifications, batching must be disabled, adding a classification requirement to every notification type. The system defaults to immediate delivery and requires explicit opt-in to batching per notification type." }
      ]
    }
  },
  {
    id: "ssd-8",
    domain: "software",
    difficulty: "hard",
    title: "Distributed File Storage",
    description: "Design a distributed file storage system like Google Drive or Dropbox.",
    constraints: [
      "Support files up to 10GB",
      "Real-time sync across devices",
      "Conflict resolution for simultaneous edits",
      "Deduplication to save storage",
      "Versioning — keep last 30 versions of each file"
    ],
    hints: [
      "How do you efficiently sync large files?",
      "Think about chunking and content-addressable storage",
      "How do you detect and resolve conflicts?"
    ],
    referenceSolution: {
      summary: "Files are split into variable-size chunks using content-defined chunking (Rabin fingerprints), with each chunk stored by its content hash for automatic deduplication. A metadata service tracks the file tree and version history as ordered lists of chunk references, while a sync service uses an event log to propagate changes to all connected devices in real-time. Conflict detection compares version vectors on concurrent edits, creating conflict copies when true conflicts are detected.",
      diagram: [
        "┌──────────────┐                      ┌──────────────────────┐",
        "│  Client Agent │─────────────────────>│  Sync Service         │",
        "│  (File Watch, │<─────────────────────│  (Per-device cursor,  │",
        "│   Chunking,   │   WebSocket/         │   push updates)       │",
        "│   Hash Comp)  │   Long-Poll          └──────────┬───────────┘",
        "└──────┬───────┘                                  │",
        "       │                                          v",
        "       │                               ┌──────────────────────┐",
        "       │                               │  Event Log (Kafka)    │",
        "       │                               │  (Ordered file change │",
        "       │                               │   events)             │",
        "       │                               └──────────────────────┘",
        "       │",
        "       │    ┌──────────────────┐    ┌──────────────────────────┐",
        "       ├───>│  Chunk Store     │    │  Metadata Service         │",
        "       │    │  (S3 / HDFS)     │    │  (PostgreSQL)             │",
        "       │    │  Content-        │    │  File tree, versions,     │",
        "       │    │  Addressable     │    │  permissions, chunk lists  │",
        "       │    └──────────────────┘    └──────────────────────────┘",
        "       │                                        │",
        "       │    ┌──────────────────┐    ┌──────────────────────────┐",
        "       └───>│  Dedup Index     │    │  Conflict Resolver        │",
        "            │  (Hash -> Chunk  │    │  (Version vectors,        │",
        "            │   Location)      │    │   conflict copies)        │",
        "            └──────────────────┘    └──────────────────────────┘"
      ].join("\n"),
      components: [
        { title: "Client Agent", detail: "Monitors local file system changes, computes chunk hashes for modified files, and uploads only new or changed chunks to the server. It maintains a local database of known chunk hashes to determine which chunks need uploading (delta sync). The agent also applies incoming changes from other devices, handling the bidirectional sync that keeps all devices in a consistent state." },
        { title: "Metadata Service", detail: "Manages the file and folder tree structure, permissions, sharing settings, and version history in a relational database. Each file version is stored as an ordered list of chunk references (hashes) rather than the actual content, making version storage extremely cheap. This service is the authority on file existence and structure, while the chunk store handles the actual bytes." },
        { title: "Chunk Store (S3 / HDFS)", detail: "A content-addressable store where each chunk is keyed by its cryptographic hash (SHA-256), providing automatic deduplication since identical chunks from different files or users map to the same key. S3 provides 11 nines of durability with automatic replication across availability zones. Chunks are immutable once written, simplifying consistency and caching." },
        { title: "Sync Service", detail: "Maintains a per-device cursor into the event log and pushes new events to connected devices via WebSocket or long-polling. When a device comes online after being offline, the sync service replays all events since its last cursor position. This event-sourced approach ensures no changes are missed regardless of how long a device was offline." },
        { title: "Event Log (Kafka)", detail: "An ordered, durable stream of all file change events (create, modify, delete, rename, move) that serves as the single source of truth for sync state. Events are partitioned by user or team to maintain ordering within a sync scope. The log also enables replay for debugging, auditing, and bootstrapping new devices." },
        { title: "Conflict Resolver", detail: "Detects concurrent edits by comparing version vectors when two devices submit changes to the same file without having seen each other's updates. True conflicts (both devices modified the same file) result in conflict copies that preserve both versions for the user to manually reconcile. Non-conflicting concurrent changes (different files, or rename vs. edit) are merged automatically." },
        { title: "Dedup Index", detail: "Maps chunk hashes to their storage locations, enabling the upload process to skip chunks that already exist in the store. This index is checked before every chunk upload, turning redundant uploads into simple hash lookups. At scale, the dedup index saves 30-60% of storage costs depending on the user base's content overlap." }
      ],
      keyDecisions: [
        { title: "Content-Defined Chunking (Rabin Fingerprint)", detail: "Variable-size chunking based on content fingerprints ensures that inserting data into the middle of a file only affects the chunks around the insertion point, not every subsequent chunk as would happen with fixed-size chunking. This dramatically improves sync efficiency for edits to large files since only the changed chunks need uploading. Typical chunk sizes range from 256KB to 4MB with Rabin fingerprint-based boundary detection." },
        { title: "Upload-Time Deduplication", detail: "Before uploading each chunk, the client checks whether the chunk hash already exists in the store, skipping the upload if it does. This check can be done in batch (send all chunk hashes, get back which are missing) to minimize round trips. Cross-user dedup saves significant storage but requires careful security consideration to prevent a user from probing whether specific content exists." },
        { title: "Version as Chunk Reference List", detail: "Storing each file version as a list of chunk hash references rather than a full copy makes version storage extremely space-efficient. Most versions share 90%+ of their chunks with adjacent versions, so the marginal cost of an additional version is tiny. Restoring a version is simply a matter of resolving the chunk references and reassembling the file." },
        { title: "Last-Writer-Wins for Non-Overlapping Edits", detail: "When concurrent edits affect different aspects of a file (e.g., one device renames, another modifies content), the system automatically merges the changes using last-writer-wins semantics. Only true content conflicts where both devices modified the same file create conflict copies that require user resolution. This approach minimizes user-facing conflicts while maintaining data safety." },
        { title: "WebSocket/Long-Poll for Real-Time Sync", detail: "Connected devices receive change notifications in real-time via persistent connections, enabling near-instant sync across devices. The sync service pushes lightweight event notifications (not actual file content) over these connections, prompting the client to fetch the full change details. This keeps the notification channel lightweight while enabling immediate sync responsiveness." }
      ],
      tradeoffs: [
        { title: "Content-Defined vs. Fixed-Size Chunking", detail: "Content-defined chunking is more efficient for sync because edits only affect local chunks, but it requires running a rolling hash (Rabin fingerprint) over the entire file content which adds CPU cost. Fixed-size chunking is simpler and faster to compute but causes all chunk boundaries to shift on any insertion, requiring re-upload of the entire file after the edit point. For a sync-focused system, the CPU cost of content-defined chunking is well worth the bandwidth savings." },
        { title: "Strong vs. Eventual Consistency", detail: "The metadata service uses strong consistency (PostgreSQL transactions) to ensure the file tree is always in a valid state, preventing scenarios like a file appearing in a deleted folder. However, chunk replication to remote regions uses eventual consistency, meaning a file might briefly be undownloadable in a remote region after upload. This split provides fast writes with eventual global availability." },
        { title: "Conflict Copies vs. Automatic Merge", detail: "Conflict copies are the safest resolution strategy since they never lose data, but they create visible clutter that users must manually clean up. Automatic merge (like OT or CRDT-based) would be seamless but is extremely complex to implement correctly for arbitrary file types and risks silently corrupting content. Conflict copies are preferred for general file storage; automatic merge is reserved for specific collaborative document formats." },
        { title: "Reference Counting for Garbage Collection", detail: "Content-addressable storage means deleting a file does not immediately free its chunks since other files or versions may reference the same chunks. A reference counting or mark-and-sweep garbage collector is needed to identify and reclaim unreferenced chunks, adding background processing complexity. The alternative of never deleting chunks is simpler but wastes storage for truly abandoned content." }
      ]
    }
  },
  {
    id: "ssd-9",
    domain: "software",
    difficulty: "easy",
    title: "Content Delivery Network",
    description: "Design a CDN that caches and serves static assets (images, CSS, JS) to users from the nearest edge server.",
    constraints: [
      "Global coverage — at least 20 PoPs (points of presence)",
      "Cache hit ratio > 95% for popular content",
      "Time to first byte < 50ms for cached content",
      "Support cache invalidation within 60 seconds",
      "Handle 500K requests/second globally"
    ],
    hints: [
      "How do you route users to the nearest edge server?",
      "What's your cache eviction strategy?",
      "How do you handle cache invalidation across all PoPs?"
    ],
    referenceSolution: {
      summary: "DNS-based anycast routing directs users to the nearest edge PoP where Nginx/Varnish servers serve cached content with LRU eviction. A tiered caching hierarchy (edge, regional, origin shield) progressively absorbs cache misses to protect the origin server from thundering herd effects. Push-based invalidation via a fanout queue ensures all PoPs purge stale content within 60 seconds of a purge request.",
      diagram: [
        "┌──────────┐     ┌───────────────┐",
        "│  Client   │────>│  GeoDNS        │  (Routes to nearest PoP)",
        "│ (Browser) │     │  Resolver      │",
        "└──────────┘     └───────┬───────┘",
        "                        │",
        "                        v",
        "               ┌──────────────────┐",
        "               │  Edge Server      │  (Nginx/Varnish, 64GB SSD)",
        "               │  (PoP: NYC)       │  (LRU + TTL eviction)",
        "               └────────┬─────────┘",
        "                        │ (cache miss)",
        "                        v",
        "               ┌──────────────────┐",
        "               │  Regional Tier   │  (Mid-tier cache,",
        "               │  (US-East)       │   reduces origin load)",
        "               └────────┬─────────┘",
        "                        │ (cache miss)",
        "                        v",
        "               ┌──────────────────┐",
        "               │  Origin Shield   │  (Single cache in front",
        "               │                  │   of origin, collapses",
        "               │                  │   duplicate fetches)",
        "               └────────┬─────────┘",
        "                        │ (cache miss)",
        "                        v",
        "               ┌──────────────────┐     ┌──────────────────┐",
        "               │  Origin Server   │     │  Invalidation     │",
        "               │  (Customer)      │     │  Service (Fanout  │",
        "               └──────────────────┘     │  to all PoPs)     │",
        "                                        └──────────────────┘"
      ].join("\n"),
      components: [
        { title: "DNS Resolver with GeoDNS", detail: "Routes users to the nearest PoP by resolving the CDN domain to different IP addresses based on the requesting DNS resolver's geographic location. This is transparent to clients and requires no client-side logic, working with any HTTP client or browser. Accuracy depends on the geolocation database and the proximity of the user's DNS resolver to the user themselves." },
        { title: "Edge Servers", detail: "Nginx or Varnish instances at each PoP that serve cached content directly from SSD-backed storage with response times under 50ms. Each edge server maintains approximately 64GB of cached content using LRU eviction combined with TTL expiration. Edge servers are the first line of defense and handle the vast majority of requests without any upstream communication." },
        { title: "Regional Tier", detail: "A mid-tier caching layer between edge servers and the origin that aggregates cache misses from multiple edge PoPs in the same region. When an edge server in NYC has a cache miss, it checks the US-East regional cache before going to the origin, reducing origin load by 50-70%. This tier stores a larger working set than individual edge servers since it serves multiple PoPs." },
        { title: "Origin Shield", detail: "A single cache layer positioned directly in front of the customer's origin server that collapses duplicate origin fetches from multiple regional tiers. If 20 regional caches simultaneously request the same uncached asset, the origin shield fetches it once and serves all 20. This protects the origin from thundering herd problems during cache invalidation or new content deployment." },
        { title: "Origin Server", detail: "The customer's actual web server that serves as the source of truth for all content. It only receives requests for assets not found in any cache tier, which should represent less than 5% of total traffic. The origin sets cache-control headers that propagate through all tiers, controlling TTL and cacheability per asset." },
        { title: "Invalidation Service", detail: "Accepts purge requests via API and fans them out to all PoPs in parallel via a pub/sub message queue. Each edge server subscribes to invalidation events and immediately removes or marks the specified content as stale. The fanout architecture ensures all 20+ PoPs receive the purge command within seconds, meeting the 60-second SLA." },
        { title: "Health Checker", detail: "Continuously monitors edge server health via active probes and removes unhealthy nodes from DNS rotation within seconds of detecting a failure. It also monitors origin server health and can serve stale content when the origin is down, providing resilience against origin outages. Health data feeds into the GeoDNS system to ensure users are never routed to failed nodes." }
      ],
      keyDecisions: [
        { title: "Anycast DNS Routing", detail: "DNS-based geographic routing is the simplest approach that works universally without any client-side changes or special protocols. Every browser and HTTP client already uses DNS resolution, making this completely transparent. The tradeoff is that routing accuracy depends on the user's DNS resolver location, which can be imprecise for users on VPNs or with distant DNS resolvers." },
        { title: "Tiered Caching Architecture", detail: "The three-tier cache hierarchy (edge -> regional -> origin shield) progressively absorbs misses, with each tier having a larger aggregate cache size. This means a cache miss at one edge PoP does not necessarily result in an origin fetch, dramatically reducing origin traffic. The tiered approach adds a small latency penalty on cache misses but provides multiplicative protection for the origin." },
        { title: "LRU with TTL Eviction", detail: "Combining LRU eviction with TTL expiration ensures that popular content stays cached (LRU) while stale content is automatically refreshed (TTL). LRU is chosen over LFU because access patterns for web assets tend to be recency-driven (a new CSS file replaces the old one). The TTL respects the origin's Cache-Control headers, giving content owners control over freshness." },
        { title: "Cache Key Composition", detail: "The cache key includes the URL plus relevant request headers (Accept-Encoding, Accept-Language) to correctly handle content negotiation without serving the wrong variant. This prevents serving a gzip-encoded response to a client that does not support gzip. The key space is carefully limited to avoid cache fragmentation from irrelevant header variations." },
        { title: "Push-Based Invalidation", detail: "Purge commands are actively pushed to all PoPs via a fanout queue rather than relying on TTL expiration, enabling content updates within 60 seconds. This is essential for scenarios like correcting a published article or removing content for legal reasons. The push approach is more complex than pull (short TTLs) but provides deterministic invalidation timing." }
      ],
      tradeoffs: [
        { title: "GeoDNS vs. Anycast IP", detail: "GeoDNS is simpler to implement and understand but can misroute users whose DNS resolver is geographically distant from them (common with VPNs and public DNS like Google 8.8.8.8). Anycast IP routing at the network layer is more accurate since it uses actual BGP topology, but it requires owning IP address space and coordinating with ISPs. Many production CDNs use a hybrid approach with anycast within regions and GeoDNS between regions." },
        { title: "Tiered Cache Latency vs. Origin Protection", detail: "Each additional cache tier adds 5-20ms of latency on cache misses due to the extra network hop and lookup. However, the tiers collectively reduce origin traffic by 95%+, preventing origin overload during traffic spikes. For a CDN serving static assets, the occasional cache-miss latency penalty is far less impactful than origin instability affecting all users." },
        { title: "Push vs. Pull Invalidation", detail: "Push invalidation provides fast, deterministic cache clearing but requires a reliable fanout mechanism that can reach all PoPs within seconds. Pull invalidation via short TTLs is architecturally simpler but means content may be stale for up to the TTL duration after an update. Push is necessary when the 60-second invalidation SLA must be guaranteed, while pull is sufficient for content that tolerates minutes of staleness." },
        { title: "Edge Cache Size vs. Hardware Cost", detail: "Larger SSD caches at each edge PoP increase the hit ratio but proportionally increase the hardware cost across 20+ locations. A 64GB cache covers the working set for most popular content, achieving 95%+ hit ratios thanks to the power-law distribution of web requests. Doubling to 128GB yields diminishing returns (perhaps 97% hit ratio) at double the storage cost per PoP." },
        { title: "Origin Shield Single Point of Failure", detail: "The origin shield creates a single point through which all origin-bound traffic must flow, making it a potential bottleneck and SPOF. If the shield goes down, all cache misses from all regions simultaneously hit the origin. Mitigating this requires high availability for the shield itself (multi-AZ deployment, health checking) or the ability to bypass it during failures." }
      ]
    }
  },
  {
    id: "ssd-10",
    domain: "software",
    difficulty: "medium",
    title: "Video Streaming Platform",
    description: "Design a video streaming service that supports live and on-demand video with adaptive bitrate streaming.",
    constraints: [
      "Support 1M concurrent viewers",
      "Adaptive bitrate: 360p to 4K",
      "Live stream latency < 10 seconds",
      "On-demand playback with instant start",
      "Support multiple devices (web, mobile, smart TV)"
    ],
    hints: [
      "How do you transcode video into multiple qualities efficiently?",
      "What streaming protocol supports adaptive bitrate?",
      "How do you handle live vs. on-demand differently?"
    ],
    referenceSolution: {
      summary: "An ingest pipeline receives live streams via RTMP/SRT and transcodes them into HLS segments at multiple bitrate ladders (360p through 4K), which are distributed globally via CDN. On-demand content is pre-transcoded using per-title encoding to optimize the bitrate ladder for each video's complexity, saving 20-40% bandwidth compared to a fixed ladder. Client-side adaptive bitrate algorithms dynamically switch quality based on network conditions and buffer level to maximize viewing quality.",
      diagram: [
        "┌──────────────┐     ┌──────────────────┐     ┌──────────────────────┐",
        "│  Streamer /   │────>│  Ingest Server    │────>│  Transcoding Pipeline │",
        "│  Uploader     │     │  (RTMP / SRT)     │     │  (FFmpeg Cluster)     │",
        "└──────────────┘     └──────────────────┘     │  360p, 480p, 720p,    │",
        "                                               │  1080p, 4K ladders    │",
        "                                               └──────────┬───────────┘",
        "                                                          │",
        "                                            ┌─────────────┼────────────┐",
        "                                            v             v            v",
        "                                     ┌───────────┐ ┌──────────┐ ┌──────────┐",
        "                                     │  Object   │ │ Manifest │ │   DRM    │",
        "                                     │  Storage  │ │ Server   │ │ Service  │",
        "                                     │  (S3)     │ │ (.m3u8)  │ │ (Encrypt │",
        "                                     │  Segments │ │          │ │ +License)│",
        "                                     └─────┬─────┘ └──────────┘ └──────────┘",
        "                                           │",
        "                                           v",
        "┌──────────┐     ┌──────────────┐   ┌───────────┐   ┌──────────────────┐",
        "│  Viewer   │<───│  CDN (Global) │<──│  Origin   │   │  Analytics        │",
        "│ (Player)  │    │  HLS Segments │   │           │   │  Pipeline         │",
        "│  ABR      │    └──────────────┘   └───────────┘   │ (QoE Metrics)     │",
        "└──────────┘                                        └──────────────────┘"
      ].join("\n"),
      components: [
        { title: "Ingest Server", detail: "Receives live video streams from broadcasters via RTMP or the newer SRT protocol, which provides better resilience to packet loss over unreliable networks. The ingest layer handles stream authentication, validates encoding parameters, and passes the raw stream to the transcoding pipeline. Multiple ingest servers in different regions ensure low-latency upload from any broadcaster location." },
        { title: "Transcoding Pipeline (FFmpeg Cluster)", detail: "Encodes incoming video into 5-6 quality ladders (360p through 4K) as HLS segments using a distributed cluster of FFmpeg workers. For live streams, transcoding happens in real-time with chunked output to minimize segment delivery latency. For on-demand content, per-title encoding analyzes each video's complexity to select optimal bitrate targets, saving 20-40% bandwidth." },
        { title: "Object Storage (S3)", detail: "Stores all video segments and manifest files with high durability and availability, serving as the permanent repository for VOD content. Live segments are written here as they are produced, with the CDN pulling from S3 as its origin. S3's virtually unlimited capacity handles the massive storage requirements of a video platform without capacity planning." },
        { title: "CDN", detail: "Caches and serves HLS segments from edge locations worldwide, absorbing the massive bandwidth required for video delivery to 1M concurrent viewers. Video segments are highly cacheable since they are immutable once produced, enabling very high cache hit ratios. Multi-CDN strategies provide redundancy and allow traffic shifting during CDN outages." },
        { title: "Manifest Server", detail: "Generates and serves .m3u8 playlist files that tell the player which quality levels are available and where to find each segment. For live streams, the manifest is dynamically updated as new segments become available. The manifest also integrates with the DRM service to include encryption keys needed for decrypting protected content." },
        { title: "DRM Service", detail: "Encrypts video segments with AES-128 and manages license key delivery through standard DRM systems (Widevine, FairPlay, PlayReady) based on the viewer's device and platform. DRM adds startup latency due to the license acquisition step but is required for premium content where studios mandate content protection. The service validates viewer entitlements before issuing decryption keys." },
        { title: "Recommendation/Catalog Service", detail: "Manages the video catalog including metadata, search indexing, and personalized recommendations that drive viewer discovery and engagement. This service handles the non-streaming aspects of the platform that drive users to content. It integrates with user behavior data from the analytics pipeline to improve recommendation quality over time." },
        { title: "Analytics Pipeline", detail: "Collects quality-of-experience metrics from every viewer session including startup time, rebuffering ratio, average bitrate, and quality switches. These metrics are critical for identifying CDN issues, transcoding problems, and client-side bugs before they affect a large user base. Data feeds into dashboards for operations teams and into the per-title encoding system for optimization." }
      ],
      keyDecisions: [
        { title: "HLS over DASH", detail: "HLS is chosen over DASH for its broader device compatibility, especially on Apple devices where DASH requires additional player libraries. HLS also has better ecosystem tooling and is simpler to implement with standard web servers. The LL-HLS (Low Latency HLS) extension brings latency close to DASH-LL while maintaining backward compatibility." },
        { title: "2-4 Second Segment Length", detail: "Segment duration balances encoding efficiency (longer segments compress better) against latency (shorter segments reduce live delay). At 2 seconds, live latency can be as low as 6-8 seconds including encoding and delivery, meeting the <10s requirement. Shorter segments increase the number of HTTP requests per minute but modern HTTP/2 connection reuse mitigates this." },
        { title: "Per-Title Encoding Optimization", detail: "Rather than using a fixed bitrate ladder for all content, each video is analyzed for visual complexity, and bitrate targets are customized accordingly. A simple talking-head video looks great at 1.5 Mbps while an action scene needs 6 Mbps for the same perceived quality. This optimization saves 20-40% of delivery bandwidth which translates directly to CDN cost savings." },
        { title: "Live Chunked Transfer", detail: "Live HLS segments are made available to the CDN as they are being encoded using chunked transfer encoding, rather than waiting for the full segment to be written. This reduces live latency by up to one segment duration since the CDN can start serving the segment before it is complete. The technique requires CDN support for partial object caching." },
        { title: "Client-Side ABR Algorithm", detail: "The adaptive bitrate selection algorithm runs in the player client, using local measurements of download speed and buffer level to decide which quality to request next. Buffer-based algorithms (like BBA) are preferred over throughput-based because they are more stable and avoid oscillating between quality levels. The server provides the available options via the manifest, but the client makes the autonomous decision." }
      ],
      tradeoffs: [
        { title: "Low-Latency vs. CDN Efficiency", detail: "Low-latency HLS with 2-second segments generates 3x more HTTP requests and smaller objects compared to standard 6-second segments, which reduces CDN cache efficiency and increases origin load. Standard HLS with longer segments achieves better compression and higher cache hit ratios but adds 4-6 seconds of additional live latency. The choice depends on whether the content is latency-sensitive (live sports, auctions) or tolerant (concerts, news)." },
        { title: "Per-Title Encoding CPU Cost vs. Bandwidth Savings", detail: "Analyzing each video for optimal bitrate targets requires an additional encoding pass that doubles transcoding CPU time and cost for VOD content. However, the 20-40% bandwidth savings on delivery quickly outweigh the one-time encoding cost for any video that receives meaningful viewership. For long-tail content with few views, a standard ladder may be more cost-effective." },
        { title: "DRM Complexity vs. Content Protection", detail: "DRM adds significant complexity (multiple vendor integrations, license server infrastructure, client compatibility testing) and increases viewer-side startup latency by 1-3 seconds for license acquisition. However, major content studios and sports leagues require DRM as a contractual obligation for premium content. A platform might offer DRM-free tiers for user-generated content while mandating DRM for licensed content." },
        { title: "Pre-Transcode All vs. On-Demand Transcoding", detail: "Pre-transcoding all uploaded content into every quality ladder ensures instant playback at all qualities but is expensive for long-tail content that may never be watched. On-demand transcoding (triggered on first view) saves cost but adds a cold-start latency of several seconds to minutes for the first viewer. A hybrid approach pre-transcodes popular content and transcodes long-tail on demand." },
        { title: "Single CDN vs. Multi-CDN", detail: "A single CDN provider is simpler to operate and negotiate pricing for, but creates a single point of failure for the entire delivery infrastructure. Multi-CDN adds a traffic management layer that can shift load between providers based on performance, cost, and availability. The operational complexity of multi-CDN is justified for large-scale platforms where CDN outages directly impact revenue." }
      ]
    }
  },
  {
    id: "ssd-11",
    domain: "software",
    difficulty: "medium",
    title: "OAuth / Identity Provider",
    description: "Design a centralized identity and authentication service that supports SSO, OAuth 2.0, and multi-factor authentication.",
    constraints: [
      "Support OAuth 2.0 and OpenID Connect",
      "Multi-factor authentication (TOTP, SMS, WebAuthn)",
      "Single sign-on across 50+ internal services",
      "Handle 10K logins per second at peak",
      "Audit log of all authentication events"
    ],
    hints: [
      "How do you store credentials securely?",
      "What's the token lifecycle (access, refresh, ID tokens)?",
      "How do you handle session revocation across all services?"
    ],
    referenceSolution: {
      summary: "A centralized identity service issues signed JWTs via standard OAuth 2.0 and OpenID Connect flows, enabling stateless token validation at each resource server without per-request calls to the auth server. Passwords are hashed with bcrypt (cost 12), and multi-factor authentication supports TOTP, SMS, and WebAuthn with phishing-resistant WebAuthn as the recommended default. Session revocation combines short-lived access tokens (15 minutes) with a Redis blocklist for force-logout scenarios.",
      diagram: [
        "┌──────────┐     ┌──────────────────────────────────────────┐",
        "│  Client   │────>│           Auth Server                     │",
        "│ (Browser/ │<────│  ┌─────────────┐  ┌───────────────────┐  │",
        "│  App)     │     │  │ Login Flow   │  │ Token Service     │  │",
        "│           │     │  │ (OAuth 2.0 / │  │ (JWT RS256,       │  │",
        "│           │     │  │  OIDC)       │  │  Refresh Rotate)  │  │",
        "│           │     │  └──────┬──────┘  └────────┬──────────┘  │",
        "└──────────┘     └─────────┼───────────────────┼─────────────┘",
        "                           │                   │",
        "            ┌──────────────┼───────────────────┼──────────┐",
        "            v              v                   v          v",
        "     ┌───────────┐ ┌───────────┐    ┌──────────┐ ┌───────────┐",
        "     │ User Store│ │ MFA       │    │ Session  │ │ Consent   │",
        "     │ (Postgres)│ │ Service   │    │ Store    │ │ Service   │",
        "     │ bcrypt    │ │ (TOTP,    │    │ (Redis)  │ │ (Scopes, │",
        "     │ hashed    │ │  WebAuthn,│    │ Active   │ │  Grants)  │",
        "     │ passwords │ │  SMS)     │    │ sessions,│ └───────────┘",
        "     └───────────┘ └───────────┘    │ blocklist│",
        "                                    └──────────┘",
        "                                         │",
        "         ┌───────────────────────────────┘",
        "         v",
        "  ┌─────────────────┐    ┌──────────────────────────────────┐",
        "  │  Audit Log       │    │  Resource Servers (50+ Services) │",
        "  │  (Kafka ->       │    │  Validate JWT locally with       │",
        "  │   Elasticsearch) │    │  public key (no auth call)       │",
        "  └─────────────────┘    └──────────────────────────────────┘"
      ].join("\n"),
      components: [
        { title: "Auth Server", detail: "The central service that implements OAuth 2.0 authorization flows (authorization code, client credentials, device code) and OpenID Connect for identity. It handles the complete login ceremony including credential validation, MFA challenge, consent screens, and token issuance. The auth server is the only component that needs to be highly available for the entire SSO ecosystem to function." },
        { title: "User Store (PostgreSQL)", detail: "Stores user profiles, bcrypt-hashed passwords, MFA enrollment records, and account metadata in a relational database with strong consistency guarantees. Password hashes use bcrypt with cost factor 12, making brute-force attacks computationally prohibitive even if the database is compromised. The user store also tracks failed login attempts for account lockout policies." },
        { title: "Token Service", detail: "Generates signed JWT access tokens using RS256 (RSA asymmetric signing) so that any resource server can validate tokens using only the public key without calling the auth server. Access tokens are short-lived (15 minutes) to limit exposure from stolen tokens, while refresh tokens last 30 days with rotation (each use issues a new refresh token). The asymmetric signing is critical because it means the signing key never needs to be shared with resource servers." },
        { title: "MFA Service", detail: "Handles second-factor authentication across three methods: TOTP (time-based one-time passwords via apps like Google Authenticator), SMS (one-time codes sent via text), and WebAuthn (hardware security keys and biometrics). WebAuthn is recommended as the primary method because it is phishing-resistant, as the browser verifies the origin during the ceremony. The MFA service also manages enrollment, recovery codes, and graceful degradation when a method is unavailable." },
        { title: "Session Store (Redis)", detail: "Tracks active user sessions across devices and maintains a token blocklist for forced logout scenarios. Redis provides the sub-millisecond lookups needed for session checks without adding latency to the authentication flow. The blocklist is only checked for force-logout events; normal token expiration relies on the JWT expiry claim." },
        { title: "Consent Service", detail: "Manages OAuth consent screens that inform users what data and permissions a third-party application is requesting, and stores granted consent decisions. Once a user consents to a set of scopes for an application, subsequent logins skip the consent screen unless the requested scopes change. This service ensures compliance with OAuth specifications and gives users transparency into application access." },
        { title: "Audit Log (Kafka to Elasticsearch)", detail: "Records every authentication event (login, logout, MFA challenge, token refresh, failed attempt, admin action) as an immutable log entry for security monitoring and compliance. Kafka provides durable event capture that does not add latency to the login flow since events are published asynchronously. Elasticsearch enables fast searching and aggregation for security incident investigation." },
        { title: "Admin Dashboard", detail: "Provides administrative interfaces for user management, MFA enforcement policies, application registration, security alert review, and audit log search. It also exposes metrics on login volume, MFA adoption rates, and failure patterns. The dashboard is accessible only to privileged administrators with additional authentication requirements." }
      ],
      keyDecisions: [
        { title: "JWTs for Access Tokens", detail: "Signed JWTs enable stateless token validation at each of the 50+ resource servers without making a network call to the auth server, which would create a bottleneck at 10K logins/second multiplied by subsequent API calls. The JWT contains the user ID, granted scopes, and expiry, giving resource servers everything they need to make authorization decisions locally. The public key for verification is fetched once and cached by each resource server." },
        { title: "Short-Lived Access + Rotating Refresh Tokens", detail: "Access tokens expire in 15 minutes, limiting the window of exposure if a token is stolen, since an attacker cannot use it beyond that window without the refresh token. Refresh token rotation means each use of a refresh token invalidates the old one and issues a new one, so a stolen refresh token is detected when the legitimate client tries to use the (now invalidated) original. This dual approach balances security against the user experience of not requiring frequent re-authentication." },
        { title: "Bcrypt with Cost Factor 12", detail: "Bcrypt is specifically designed for password hashing with a tunable work factor that increases computational cost to resist brute-force attacks. Cost factor 12 takes approximately 250ms per hash on modern hardware, making large-scale offline cracking impractical even with GPU acceleration. The cost factor can be incrementally increased over time as hardware improves, re-hashing passwords transparently on the next login." },
        { title: "WebAuthn as Preferred MFA", detail: "WebAuthn provides the strongest second factor because the browser cryptographically binds the authentication to the origin URL, preventing phishing attacks where users are tricked into entering codes on fake sites. TOTP and SMS are offered as fallbacks for users without hardware keys, with SMS as the last resort due to its vulnerability to SIM swapping. Organizational policies can mandate WebAuthn for high-privilege accounts." },
        { title: "Blocklist for Force-Logout", detail: "Since JWTs cannot be individually revoked before their expiry, a Redis-based blocklist catches the edge case of needing to force-logout a user (account compromise, termination). Only force-logout events add entries to the blocklist, keeping it small and fast to check. Resource servers check the blocklist only for sensitive operations, not every API call, balancing security with performance." }
      ],
      tradeoffs: [
        { title: "Stateless JWTs vs. Instant Revocation", detail: "JWTs provide excellent scalability through stateless validation but fundamentally cannot be revoked before their expiry without introducing some state (the blocklist). Short TTLs (15 minutes) minimize the risk window, and the blocklist handles the rare force-logout case. Opaque tokens with server-side lookup would provide instant revocation but require every API call to check with the auth server, creating a scalability bottleneck." },
        { title: "Refresh Token Rotation vs. Client Complexity", detail: "Rotating refresh tokens detect token theft (two clients trying to use the same refresh token) but require clients to correctly handle the token swap on every refresh. If a client fails to store the new refresh token (crash, network error), the user must re-authenticate, which can frustrate users on unstable connections. The security benefit outweighs the UX impact for most applications, but some choose non-rotating refresh tokens for simplicity." },
        { title: "Centralized Auth as Single Point of Failure", detail: "A centralized identity provider means that if the auth server goes down, no user can log in to any of the 50+ services, making it the most critical component in the ecosystem. Multi-region deployment with active-active failover mitigates this but adds complexity and cost. The alternative of federated auth (each service manages its own auth) eliminates the SPOF but makes SSO impossible and fragments the user experience." },
        { title: "WebAuthn Adoption vs. Accessibility", detail: "WebAuthn provides the best security but requires users to have a hardware security key, a device with biometric capability, or a platform authenticator, which not all users possess. Mandating WebAuthn would lock out users without compatible hardware, so fallback methods must always be available. Organizations can incentivize WebAuthn adoption while keeping TOTP as a universal fallback." },
        { title: "Comprehensive Audit Logging vs. Volume", detail: "Logging every authentication event provides complete visibility for security investigations and compliance audits but generates enormous write volume at 10K logins/second. The async pipeline via Kafka prevents logging from impacting authentication latency, but the storage and indexing costs in Elasticsearch grow linearly with traffic. Retention policies (e.g., 90 days hot, 1 year cold storage) manage costs while meeting compliance requirements." }
      ]
    }
  },
  {
    id: "ssd-12",
    domain: "software",
    difficulty: "hard",
    title: "Real-Time Multiplayer Game Server",
    description: "Design the backend infrastructure for a real-time multiplayer game supporting 100-player matches with authoritative server state.",
    constraints: [
      "100 players per match, 64-tick server (updates every 15.6ms)",
      "Client-to-server latency compensation (< 200ms playable)",
      "Authoritative server — clients cannot cheat by modifying state",
      "Matchmaking with skill-based ranking (ELO/Glicko)",
      "Global deployment with < 50ms to nearest server"
    ],
    hints: [
      "How do you handle the mismatch between client prediction and server state?",
      "What networking model works at 64 ticks?",
      "How do you scale game servers vs. persistent services?"
    ],
    referenceSolution: {
      summary: "Dedicated game server processes run the authoritative simulation at 64 tick rate using a custom UDP protocol with reliability layers for critical events. Client-side prediction provides responsive input handling while server reconciliation corrects divergence, and lag compensation rewinds server state to the client's perspective time for fair hit detection. A fleet management layer dynamically provisions and deprovisions game server pods based on matchmaking demand.",
      diagram: [
        "┌──────────────┐     ┌──────────────────┐     ┌───────────────────┐",
        "│  Game Client  │────>│  Game Server      │<────│  Fleet Manager     │",
        "│  (Prediction, │<────│  (Authoritative   │     │  (Agones / K8s,    │",
        "│   Input Send, │ UDP │   Simulation,     │     │   Scale up/down)   │",
        "│   Reconcile)  │     │   64 tick)        │     └───────────────────┘",
        "└──────────────┘     └────────┬─────────┘",
        "       │                      │",
        "       │              ┌───────┴──────────┐",
        "       │              │                  │",
        "       │              v                  v",
        "       │     ┌──────────────────┐ ┌──────────────────┐",
        "       │     │  State Snapshot   │ │  Anti-Cheat       │",
        "       │     │  System (Delta    │ │  (Server-side     │",
        "       │     │   Compression)   │ │   Validation)     │",
        "       │     └──────────────────┘ └──────────────────┘",
        "       │",
        "       │     ┌──────────────────┐     ┌──────────────────┐",
        "       └────>│  Matchmaking      │────>│  Lobby Service    │",
        "             │  (ELO/Glicko,     │     │  (Teams, Map,     │",
        "             │   Queue Mgmt)     │     │   Server Assign)  │",
        "             └──────────────────┘     └──────────────────┘",
        "                    │",
        "                    v",
        "             ┌──────────────────┐     ┌──────────────────┐",
        "             │  Player DB        │     │  Replay System    │",
        "             │  (Profiles, ELO,  │     │  (Input Record    │",
        "             │   Stats, Unlocks) │     │   for Playback)   │",
        "             └──────────────────┘     └──────────────────┘"
      ].join("\n"),
      components: [
        { title: "Game Server Process", detail: "Runs the complete game simulation as the single authoritative source of truth, validating all player inputs and computing game state at 64 ticks per second (every 15.6ms). No game state mutation happens on the client; clients only send inputs and receive state updates, preventing client-side cheating. Each game server process handles one match, and its lifecycle is tied to that match's duration." },
        { title: "Fleet Manager (Agones/Custom)", detail: "Dynamically provisions and deprovisions game server pods based on matchmaking demand, scaling up when player queues grow and scaling down during low-traffic periods. Agones (built on Kubernetes) provides game server lifecycle management including health checking, allocation tracking, and graceful shutdown. This layer ensures servers are available within seconds of being needed while minimizing idle resource costs." },
        { title: "Matchmaking Service", detail: "Implements skill-based matchmaking using ELO or Glicko-2 rating systems, searching for groups of players with similar skill levels to create balanced matches. The matchmaker balances match quality (similar skill) against queue time (faster matching), widening the skill range the longer a player waits. It also handles party grouping, region preferences, and game mode selection." },
        { title: "Lobby Service", detail: "Manages pre-game rooms where matched players are assembled, teams are assigned, and map/mode selection occurs before the game server is allocated. The lobby handles the transition from matchmaking result to actual game session, coordinating with the fleet manager to assign an available server. It also manages reconnection logic for players who disconnect during the lobby phase." },
        { title: "Networking Layer", detail: "A custom UDP protocol with selective reliability provides the foundation for all game traffic between clients and servers. Unreliable channels carry state snapshots and input (where stale data should be dropped, not retried), while reliable channels handle critical events like scoring, chat, and game state transitions. The protocol includes packet sequencing, acknowledgments for reliable messages, and congestion control." },
        { title: "State Snapshot System", detail: "Generates periodic full state snapshots and per-tick delta-compressed updates that communicate the game world to all connected clients. Delta compression encodes only what changed since the last acknowledged snapshot per client, reducing bandwidth by 80% compared to sending full state every tick. Clients interpolate between snapshots to render smooth visuals despite receiving updates at 64 Hz." },
        { title: "Player Database", detail: "Stores persistent player data including profiles, skill ratings, match history, statistics, and unlocked cosmetics/items in PostgreSQL. This database is separate from the game server's in-memory simulation state and is only read/written at match start and end, not during gameplay. Skill ratings are updated after each match using the ELO/Glicko formula based on match outcome." },
        { title: "Anti-Cheat Service", detail: "Performs server-side validation of all player actions, checking movement speed, action timing, damage calculations, and resource consumption against game rules. Because the server is authoritative, client-side hacks cannot directly modify game state, but they can still provide unfair advantages through information gathering or automated input. Server-side detection complements client-side anti-cheat to provide layered protection." },
        { title: "Replay System", detail: "Records all player inputs and server state snapshots for every match, enabling post-match playback for dispute resolution, content creation, and anti-cheat review. Since the game simulation is deterministic given the same inputs, replays can be reconstructed from input recordings alone, minimizing storage requirements. Replays also serve as training data for detecting new cheat patterns." }
      ],
      keyDecisions: [
        { title: "UDP Over TCP", detail: "UDP eliminates TCP's head-of-line blocking problem where a single lost packet delays all subsequent packets until it is retransmitted. In a 64-tick game, a 200ms retransmission delay would cause 12 missed ticks of unacceptable lag. The custom reliability layer on top of UDP provides retransmission only for critical events while allowing state snapshots to be dropped when superseded by newer data." },
        { title: "Client-Side Prediction with Server Reconciliation", detail: "The client immediately simulates the effect of local player input without waiting for server confirmation, providing responsive 0-latency feel for movement and actions. When the server's authoritative state arrives, the client compares its prediction against the server's result and corrects any divergence through interpolation. This technique makes the game feel responsive even at 100ms+ latency while maintaining server authority." },
        { title: "Lag Compensation via State Rewind", detail: "When processing a player's shot or action, the server rewinds the game state to what that player was seeing at their point in time (accounting for network latency), then evaluates the action against that historical state. This ensures that what a player sees and clicks on is what they hit, regardless of their ping. The rewind window is capped at 200ms to prevent extreme exploitation by artificially high-ping players." },
        { title: "Delta Compression for State Updates", detail: "Rather than sending the full game state (100 player positions, health, animations, etc.) every tick, only the changes since the last acknowledged state are sent per client. This reduces per-tick bandwidth from potentially 50KB (full state) to 2-5KB (deltas) per client, which is essential for supporting 100 players at 64 ticks. Each client's delta is computed against that specific client's last acknowledged baseline." },
        { title: "Dedicated Servers Over Peer-to-Peer", detail: "Dedicated servers eliminate the host advantage inherent in P2P architectures where one player has 0ms latency while others have full round-trip latency. Dedicated servers also enable server-authoritative anti-cheat since no client has access to the full game state. The cost of running dedicated servers is significant but essential for competitive integrity in skill-based matchmaking." }
      ],
      tradeoffs: [
        { title: "64-Tick vs. 32-Tick Server Rate", detail: "64-tick provides smoother gameplay and more precise hit detection but doubles the bandwidth and CPU cost compared to 32-tick. Most casual players cannot perceive the difference above 30 tick, but competitive players notice the improved responsiveness and fairness. The choice depends on the game genre: competitive shooters benefit from 64+ tick, while strategy or RPG games work fine at 20-30 tick." },
        { title: "Client Prediction Responsiveness vs. Rubber-Banding", detail: "Aggressive client prediction makes the game feel responsive by immediately showing the result of player input, but creates visible rubber-banding when the server corrects a wrong prediction. Conservative prediction (waiting more for server confirmation) reduces rubber-banding but adds perceived input lag. The correction threshold and interpolation speed must be tuned per game to find the right balance." },
        { title: "Lag Compensation Fairness Window", detail: "Lag compensation up to 200ms makes the game feel fair for high-ping players who see and react to game state that is 200ms old, but it means a low-ping player can be hit by someone shooting at where they were 200ms ago. Reducing the compensation window penalizes high-ping players but feels fairer to low-ping players. Most competitive games cap at 150-200ms and accept that very high-ping players will be disadvantaged." },
        { title: "Dedicated Server Cost vs. P2P Savings", detail: "Running dedicated servers for every active match requires significant compute infrastructure, potentially thousands of servers during peak hours, with real ongoing operational cost. P2P eliminates server costs entirely but introduces host advantage, makes anti-cheat nearly impossible, and degrades when the host has poor connectivity. For any game with competitive matchmaking, the integrity benefits of dedicated servers justify the cost." },
        { title: "Global Deployment Scope", detail: "Achieving <50ms latency globally requires server presence in 20+ geographic regions, which multiplies infrastructure costs and operational complexity. Fewer regions are cheaper but create latency dead zones where players in underserved areas have poor experiences. A phased approach starting with major population centers (NA, EU, Asia) and expanding based on player distribution balances cost against coverage." }
      ]
    }
  },
  {
    id: "ssd-13",
    domain: "software",
    difficulty: "hard",
    title: "Event-Driven Microservices Platform",
    description: "Design an event-driven architecture platform that enables dozens of microservices to communicate asynchronously with exactly-once processing guarantees.",
    constraints: [
      "Support 50+ microservices producing and consuming events",
      "Exactly-once processing semantics",
      "Event schema evolution without breaking consumers",
      "Event replay capability for debugging and recovery",
      "End-to-end latency < 500ms for 99th percentile"
    ],
    hints: [
      "How do you achieve exactly-once in a distributed system?",
      "How do you handle schema changes over time?",
      "What's your strategy for event ordering?"
    ],
    referenceSolution: {
      summary: "A Kafka-based event bus provides the durable, ordered backbone for asynchronous communication between 50+ microservices, with a schema registry enforcing compatibility rules on event evolution. Exactly-once semantics are achieved through the combination of the transactional outbox pattern on the producer side (events written to a database outbox table atomically with business logic) and idempotent consumers on the receiving side (deduplication via processed event ID tracking). A dead letter queue captures failed events for investigation without blocking the main processing pipeline.",
      diagram: [
        "┌───────────────────────────────────────────────────────────────────┐",
        "│                    Producer Service                               │",
        "│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────┐    │",
        "│  │ Business      │───>│ DB Transaction│───>│ Outbox Table     │    │",
        "│  │ Logic         │    │ (Atomic Write)│    │ (Events pending  │    │",
        "│  └──────────────┘    └──────────────┘    │  publish)        │    │",
        "│                                          └────────┬─────────┘    │",
        "└───────────────────────────────────────────────────┼──────────────┘",
        "                                                    │ (Outbox Publisher)",
        "                                                    v",
        "  ┌─────────────────┐    ┌──────────────────────────────────────┐",
        "  │  Schema Registry │<──│        Event Bus (Kafka)              │",
        "  │  (Avro/Protobuf, │   │  ┌─────────┐ ┌─────────┐ ┌───────┐ │",
        "  │   Compatibility  │   │  │ Topic A │ │ Topic B │ │Topic N│ │",
        "  │   Checks)        │   │  │(Part by │ │         │ │       │ │",
        "  └─────────────────┘   │  │entity ID)│ │         │ │       │ │",
        "                         │  └────┬────┘ └─────────┘ └───────┘ │",
        "                         └───────┼────────────────────────────┘",
        "                                 │",
        "              ┌──────────────────┼──────────────────┐",
        "              v                  v                  v",
        "  ┌──────────────────┐┌──────────────────┐┌──────────────────┐",
        "  │ Consumer Service  ││ Consumer Service  ││ Consumer Service  │",
        "  │ ┌──────────────┐ ││ ┌──────────────┐ ││                   │",
        "  │ │Idempotency   │ ││ │Idempotency   │ ││                   │",
        "  │ │Store (Redis) │ ││ │Store (Redis) │ ││                   │",
        "  │ └──────────────┘ ││ └──────────────┘ ││                   │",
        "  └──────────────────┘└──────────────────┘└──────────────────┘",
        "              │",
        "              v (on failure after max retries)",
        "  ┌──────────────────┐    ┌──────────────────┐    ┌────────────┐",
        "  │  Dead Letter      │    │  Event Catalog    │    │ Monitoring │",
        "  │  Queue             │    │  (Registry of     │    │ Dashboard  │",
        "  └──────────────────┘    │   all events)     │    └────────────┘",
        "                          └──────────────────┘"
      ].join("\n"),
      components: [
        { title: "Event Bus (Kafka)", detail: "Provides the central nervous system of the platform with durable, partitioned topics organized by domain (e.g., orders, users, payments). Kafka's log-based architecture naturally supports replay by allowing consumers to reset their offset to any point in time, enabling debugging and recovery scenarios. Configurable retention (default 7 days) balances replay capability against storage costs." },
        { title: "Schema Registry (Confluent)", detail: "Enforces schema compatibility rules on all events, ensuring that producers cannot publish events that would break existing consumers. It supports Avro and Protobuf schemas with configurable compatibility modes (backward, forward, full) per topic. The registry serves as the contract layer between teams, preventing the schema mismatches that are the most common source of production incidents in event-driven systems." },
        { title: "Producer SDK", detail: "A standardized client library used by all producing services that handles schema validation, serialization, correlation ID propagation, and distributed tracing headers. The SDK enforces organizational standards so that individual teams do not need to understand Kafka internals to produce well-formed events. It also implements the outbox publisher pattern, polling the service's outbox table and publishing events to Kafka." },
        { title: "Consumer Framework", detail: "A standardized framework that handles offset management, retry logic with exponential backoff, dead letter routing, and idempotency checking for all consuming services. It provides hooks for business logic while managing the boilerplate of reliable event processing. The framework also handles graceful shutdown, ensuring in-flight events are either completed or safely re-queued before the process exits." },
        { title: "Idempotency Store (Redis)", detail: "Each consumer instance tracks the IDs of recently processed events in Redis with a TTL, checking this store before processing each event to detect and skip duplicates. The TTL is set to exceed the maximum time an event could be redelivered (typically 24 hours), after which Kafka's offset tracking prevents redelivery. This store is the key mechanism that elevates at-least-once Kafka delivery to effectively exactly-once processing." },
        { title: "Dead Letter Queue", detail: "Captures events that have failed processing after exhausting the configured retry count, preserving them with full error context (stack trace, original event, consumer metadata) for manual investigation. Events in the DLQ do not block processing of subsequent events in the same partition, preventing poison messages from stalling the pipeline. Operations teams can replay events from the DLQ back to the original topic after fixing the root cause." },
        { title: "Event Catalog", detail: "A searchable registry that documents every event type in the platform, including its schema, producing service(s), consuming service(s), and example payloads. This catalog is auto-generated from the schema registry and service metadata, providing a live map of the platform's event-driven communication topology. It is essential for onboarding new teams and understanding the impact of proposed changes." },
        { title: "Monitoring Dashboard", detail: "Displays real-time consumer lag (how far behind each consumer is from the latest event), processing rates, error rates, and end-to-end latency per topic and consumer group. Consumer lag is the most critical metric because growing lag indicates a consumer cannot keep up with production rate, which will eventually violate the 500ms latency SLA. Alerts trigger when lag exceeds configurable thresholds." }
      ],
      keyDecisions: [
        { title: "Exactly-Once via Idempotent Consumers", detail: "Rather than relying on Kafka's built-in exactly-once semantics (which only work within Kafka-to-Kafka pipelines), the platform achieves exactly-once processing through idempotent consumer logic. Each consumer checks the idempotency store before processing and records the event ID after successful processing, effectively deduplicating any redelivered events. This approach works regardless of the downstream side effects (database writes, API calls, etc.)." },
        { title: "Outbox Pattern for Reliable Publishing", detail: "Producers write events to an outbox table in the same database transaction as their business logic, guaranteeing that events are created if and only if the business operation succeeds. A separate publisher process polls the outbox table and publishes events to Kafka, handling retries and delivery confirmation. This eliminates the dual-write problem where a service updates its database but fails to publish the event (or vice versa)." },
        { title: "Backward-Compatible Schema Evolution", detail: "The schema registry enforces backward compatibility by default, meaning new schema versions can add optional fields but cannot remove or rename existing fields. This ensures that consumers running the old schema version can still deserialize events produced with the new schema. Breaking changes require a migration process: create a new topic version, migrate consumers, then deprecate the old topic." },
        { title: "Partition by Entity ID", detail: "Events are partitioned by their entity ID (e.g., order_id, user_id), ensuring all events for the same entity land in the same partition and are processed in order. This guarantees causal ordering within an entity, which is the ordering level that matters for most business logic (e.g., order created before order paid). Cross-entity ordering is not guaranteed but is rarely needed." },
        { title: "7-Day Default Retention with Extension", detail: "A 7-day retention period provides a reasonable replay window for debugging and recovery without incurring the storage cost of permanent retention. Individual topics can be configured with longer retention when replay is a key requirement (e.g., event sourcing patterns). For true permanent storage, events are also archived to S3 via a connector for long-term analytics and compliance." }
      ],
      tradeoffs: [
        { title: "Kafka Operational Complexity vs. Capability", detail: "Kafka provides durability, ordering, replay, and high throughput that simpler message brokers (RabbitMQ, SQS) cannot match, but it is significantly more complex to operate, requiring ZooKeeper/KRaft, careful partition management, and monitoring of broker health. Managed Kafka services (Confluent Cloud, MSK) reduce operational burden at higher cost. For a 50+ service platform where replay and ordering are critical, Kafka's capabilities justify its complexity." },
        { title: "Outbox Pattern Overhead vs. Reliability", detail: "The outbox pattern adds a database table, a publisher process, and publication latency (polling interval, typically 100-500ms) to every event-producing service. However, it provides the strongest guarantee against lost events, which is essential when events trigger financial transactions, inventory changes, or other operations that cannot be silently dropped. The 100-500ms latency overhead is well within the 500ms end-to-end budget." },
        { title: "Idempotency Store Latency vs. Dedup Guarantee", detail: "Checking Redis before processing each event adds approximately 1ms of latency, which is negligible relative to the 500ms budget but accumulates at high throughput. The alternative of relying solely on Kafka's offset tracking avoids this cost but does not protect against duplicates during consumer rebalancing or crash recovery. The 1ms cost per event is a worthwhile investment for correct exactly-once behavior in a system processing financial and inventory events." },
        { title: "Schema Registry Deployment Friction vs. Safety", detail: "The schema registry rejects non-compatible schema changes at deploy time, which can block deployments and require schema negotiation between teams. Without it, schema mismatches would cause runtime deserialization failures that are much harder to debug and can affect multiple consumer services simultaneously. The upfront friction of compatibility checks is far less costly than production incidents from schema breaks." },
        { title: "Per-Entity Ordering vs. Parallelism", detail: "Partitioning by entity ID limits parallelism within a partition to a single consumer thread, meaning a hot entity (high event volume) can become a bottleneck. Increasing the partition count helps by distributing entities across more partitions, but a single extremely active entity still serializes on one partition. For most applications, per-entity event rates are low enough that this is not a practical concern." }
      ]
    }
  },

  // ===================== ELECTRONIC SYSTEM DESIGN =====================
  {
    id: "esd-1",
    domain: "electronics",
    difficulty: "easy",
    title: "Battery-Powered Temperature Logger",
    description: "Design an embedded system that logs temperature readings to non-volatile memory and runs on a coin cell battery for at least 1 year.",
    constraints: [
      "Sample temperature every 10 minutes",
      "Store at least 6 months of readings",
      "CR2032 coin cell (225 mAh)",
      "Operating range: -20\u00b0C to 60\u00b0C",
      "USB interface for data retrieval"
    ],
    hints: [
      "What's the power budget per sample cycle?",
      "How do you minimize sleep current?",
      "How much memory do you need for 6 months of data?"
    ],
    referenceSolution: {
      summary: "Ultra-low-power MCU in deep sleep mode, waking periodically to read a digital temperature sensor and store data in external flash memory. The system spends over 99.9% of its time in sub-microamp sleep, with brief wake cycles of roughly 50ms to sample, timestamp, and write a reading. USB data retrieval is powered entirely from the USB bus to avoid draining the coin cell.",
      diagram: [
        "\u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "\u2502              Battery-Powered Temperature Logger              \u2502",
        "\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        " \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510    3V     \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502  CR2032   \u2502\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u25b6\u2502   LDO (<1\u00b5A Iq)   \u2502",
        " \u2502 (225mAh) \u2502         \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518              \u2502 Regulated VCC",
        "          \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u253c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "          \u2502                \u2502                \u2502",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502  MCU          \u2502  \u2502 Temp Sensor \u2502  \u2502 SPI Flash   \u2502",
        "  \u2502 STM32L0 /     \u2502  \u2502  TMP117    \u2502  \u2502 W25Q16     \u2502",
        "  \u2502 MSP430        \u2502  \u2502 (\u00b10.1\u00b0C)   \u2502  \u2502 (2MB)      \u2502",
        "  \u2502               \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "  \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510   \u2502       \u25b2 I2C            \u25b2 SPI",
        "  \u2502  \u2502  RTC  \u2502   \u2502       \u2502                \u2502",
        "  \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518   \u2502\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "          \u2502 UART",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510    \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502 USB-UART      \u2502    \u2502  USB Host   \u2502",
        "  \u2502 Bridge (CH340)\u2502\u2500\u2500\u2500\u25b6\u2502  (PC/Mac)   \u2502",
        "  \u2502 (USB-powered) \u2502    \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518"
      ].join("\n"),
      components: [
        {
          title: "MCU (STM32L0 or MSP430)",
          detail: "An ultra-low-power microcontroller with sub-1\u00b5A deep sleep current and a fast wake-up time. These families are purpose-built for energy harvesting and coin-cell applications, offering integrated low-power timers that can trigger periodic wakeups without external components."
        },
        {
          title: "Temperature Sensor (TMP117)",
          detail: "A high-accuracy digital I2C temperature sensor with \u00b10.1\u00b0C precision and an auto-shutdown mode that draws near-zero current between conversions. Choosing a digital sensor avoids the need for an ADC, reference voltage, and calibration that an analog thermistor would require."
        },
        {
          title: "Flash Memory (W25Q16 - 2MB SPI Flash)",
          detail: "A 2MB SPI NOR flash that can store approximately 26,000 readings (well over 6 months at 10-minute intervals). SPI flash offers fast sequential writes, low standby current, and is far cheaper per bit than EEPROM, though it requires block-erase operations."
        },
        {
          title: "USB-UART Bridge (CH340)",
          detail: "A low-cost USB-to-UART bridge chip that is powered entirely from the USB bus, meaning it draws zero current from the coin cell. When plugged in, the MCU detects USB power and switches into data download mode, streaming logged readings to the host PC."
        },
        {
          title: "Voltage Regulator (Ultra-low Iq LDO)",
          detail: "An LDO with sub-1\u00b5A quiescent current that regulates the coin cell voltage down to the MCU and sensor operating voltage. Alternatively, some designs run directly from the coin cell at 3V to eliminate the regulator entirely, but this limits component choices to those tolerating the full 3.0V-to-2.0V discharge curve."
        },
        {
          title: "RTC (Internal or External DS3231)",
          detail: "A real-time clock providing accurate wake-up timing and timestamps for each reading. The internal RTC on the MCU saves components but may drift more over months; an external DS3231 with a built-in TCXO keeps time accurate to \u00b12 ppm but adds cost and board area."
        }
      ],
      keyDecisions: [
        {
          title: "Power Budget Calculation",
          detail: "With 225mAh over 8,760 hours (1 year), the average current budget is roughly 25\u00b5A. Deep sleep at under 1\u00b5A and a 50ms active window every 10 minutes keeps the average well within this budget. This leaves margin for flash writes and occasional USB sessions."
        },
        {
          title: "Compact Data Format",
          detail: "Each reading is stored as 2 bytes for temperature and 4 bytes for timestamp, totaling 6 bytes. Over 6 months (26,280 readings), this requires only about 158KB, fitting easily in the 2MB flash. The compact binary format avoids the overhead of text-based logging."
        },
        {
          title: "Digital Sensor over Analog",
          detail: "A digital I2C sensor like the TMP117 eliminates ADC noise, voltage reference drift, and calibration complexity. It returns a factory-calibrated reading in a single I2C transaction, simplifying both hardware and firmware."
        },
        {
          title: "USB Circuit Isolation",
          detail: "The USB-UART bridge and its supporting components are powered solely from the USB bus voltage (5V from host). This means the entire USB subsystem draws zero current from the coin cell during normal logging operation, preserving battery life."
        },
        {
          title: "Circular Buffer with Wear Leveling",
          detail: "Flash memory is organized as a circular buffer so that when storage is full, the oldest readings are overwritten. Wear leveling distributes erase cycles across all flash blocks to prevent premature failure of any single block, extending flash life well beyond the product lifetime."
        }
      ],
      tradeoffs: [
        {
          title: "Internal vs. External RTC",
          detail: "The internal RTC in most ultra-low-power MCUs is sufficient and saves board space and cost. However, it can drift by several minutes over a year due to temperature-sensitive crystal variation. An external DS3231 with an integrated TCXO holds \u00b12 ppm accuracy but adds roughly $2 and 8 pins of board space."
        },
        {
          title: "SPI Flash vs. EEPROM",
          detail: "SPI flash is significantly cheaper per megabyte and offers faster sequential writes than EEPROM. However, flash requires block-erase operations (typically 4KB at a time) before rewriting, which complicates the circular buffer logic and briefly increases power draw during erase cycles."
        },
        {
          title: "Direct Coin Cell vs. Regulated Supply",
          detail: "Running directly from the coin cell at 3V avoids the quiescent current of an LDO, but the coin cell voltage sags from 3.0V to 2.0V over its life. This limits MCU and sensor choices to those with wide operating voltage ranges. An LDO provides a stable rail but consumes a small amount of current continuously."
        },
        {
          title: "Sampling Interval Trade-off",
          detail: "Logging every 10 minutes strikes a balance between data resolution and battery life. More frequent sampling (e.g., every minute) would drain the battery roughly 10x faster, while less frequent sampling (e.g., hourly) would miss temperature transients but extend battery life well beyond the 1-year target."
        }
      ]
    }
  },
  {
    id: "esd-2",
    domain: "electronics",
    difficulty: "easy",
    title: "Smart Door Lock Controller",
    description: "Design the electronic control system for a smart door lock with keypad, Bluetooth, and physical key backup.",
    constraints: [
      "4x AA battery powered (must last 6+ months)",
      "4-digit PIN entry via capacitive keypad",
      "Bluetooth Low Energy for phone-based unlock",
      "Motor-driven deadbolt mechanism",
      "Tamper detection and alarm"
    ],
    hints: [
      "How do you power the motor without browning out the MCU?",
      "What security measures protect the BLE communication?",
      "How do you handle low battery situations?"
    ],
    referenceSolution: {
      summary: "BLE-capable MCU driving an H-bridge motor controller, with capacitive touch for keypad and interrupt-driven wake from deep sleep. The system sleeps at under 5\u00b5A until a touch event or BLE connection triggers a wake interrupt, then actuates the deadbolt motor for under one second per lock/unlock cycle. A bulk capacitor on the motor rail prevents voltage sag from resetting the MCU during high-current motor actuation.",
      diagram: [
        "\u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "\u2502              Smart Door Lock Controller               \u2502",
        "\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        " \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510   6V-3.6V   \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 4x AA     \u2502\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u25b6\u2502 Buck/Boost     \u2502",
        " \u2502 Batteries \u2502            \u2502 3.3V Regulated \u2502",
        " \u2514\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2518            \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "      \u2502 Battery direct          \u2502 3.3V to all logic",
        "      \u2502  (motor rail)           \u2502",
        " \u250c\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510    \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 1000\u00b5F Bulk  \u2502    \u2502  MCU (nRF52832)          \u2502",
        " \u2502 Capacitor   \u2502    \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510          \u2502",
        " \u2514\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518    \u2502  \u2502 BLE Radio \u2502\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u25b6 Phone App",
        "      \u2502               \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518          \u2502",
        " \u250c\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510    \u2514\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        " \u2502 H-Bridge     \u2502       \u2502       \u2502      \u2502",
        " \u2502 DRV8837     \u2502\u25c0\u2500\u2500\u2500\u2500\u2500\u2518   \u250c\u2500\u2500\u2500\u2534\u2510  \u250c\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2514\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518 GPIO  \u2502Touch\u2502  \u2502 Tamper   \u2502",
        "      \u2502              \u2502 Pad \u2502  \u2502 Switch + \u2502",
        " \u250c\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u2502MPR  \u2502  \u2502 Piezo    \u2502",
        " \u2502 DC Gear     \u2502  \u2502 121 \u2502  \u2502 Buzzer   \u2502",
        " \u2502 Motor +     \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2518  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        " \u2502 Position Sw \u2502",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518"
      ].join("\n"),
      components: [
        {
          title: "MCU with BLE (nRF52832)",
          detail: "A Cortex-M4 processor with an integrated BLE radio, chosen because it combines wireless capability and general-purpose I/O in a single chip. Its 1.9\u00b5A sleep current with RAM retention and fast wake-up make it ideal for battery-powered applications where the device is idle 99% of the time."
        },
        {
          title: "Capacitive Touch Controller (MPR121)",
          detail: "A 12-key capacitive touch controller with an I2C interface that handles all touch detection in hardware and can generate interrupts to wake the MCU. Capacitive pads have no moving parts to wear out and can be sealed behind a waterproof surface, unlike mechanical buttons."
        },
        {
          title: "H-Bridge Motor Driver (DRV8837)",
          detail: "A compact H-bridge driver rated for up to 1.8A continuous, providing bidirectional control of the DC motor for both locking and unlocking. It accepts logic-level inputs directly from the MCU and includes internal protection against shoot-through."
        },
        {
          title: "DC Gear Motor",
          detail: "A low-RPM, high-torque geared DC motor that drives the deadbolt throw. The gear reduction provides enough torque to overcome mechanical resistance while keeping the motor small. Each actuation lasts under one second, keeping the peak current draw brief."
        },
        {
          title: "Position Sensor (Microswitch or Hall Effect)",
          detail: "A sensor that confirms the deadbolt has reached its fully locked or unlocked position, allowing the MCU to cut motor power at the right moment. Without position feedback, the motor could stall against the end stop, wasting power and generating heat."
        },
        {
          title: "Piezo Buzzer",
          detail: "Provides audible feedback beeps for keypad presses, successful/failed unlock, and tamper alarms. A piezo element draws minimal current and produces loud output, making it ideal for battery-powered alarm applications."
        },
        {
          title: "Tamper Switch",
          detail: "A normally-closed switch that detects if the lock enclosure has been physically opened or pried. When triggered, it wakes the MCU from sleep to activate the alarm buzzer and optionally send a BLE notification if a phone is in range."
        },
        {
          title: "Buck/Boost Converter",
          detail: "Maintains a stable 3.3V output from the 4xAA battery pack across its full voltage range (6V fresh down to 3.6V depleted). A buck-boost topology handles both the above-3.3V and near-3.3V portions of the discharge curve efficiently."
        }
      ],
      keyDecisions: [
        {
          title: "Single-Chip BLE + MCU",
          detail: "The nRF52832 combines a Cortex-M4 processor and BLE radio in one package, eliminating the need for a separate wireless module. This reduces component count, board area, and power consumption compared to a two-chip solution with an external BLE module."
        },
        {
          title: "Brief Motor Actuation",
          detail: "The motor runs for less than one second per lock/unlock cycle, drawing a peak of roughly 500mA. This brief high-current pulse has negligible impact on overall battery life since it happens only a few times per day."
        },
        {
          title: "Bulk Capacitor for Motor Supply",
          detail: "A 1000\u00b5F capacitor on the motor power rail absorbs the inrush current spike when the motor starts, preventing the battery voltage from sagging below the MCU's minimum operating voltage. This is critical because AA batteries have significant internal resistance, especially in cold weather."
        },
        {
          title: "Encrypted BLE Bonding",
          detail: "BLE uses encrypted bonding so the phone must be explicitly paired with the lock, not merely nearby. This prevents replay attacks and unauthorized access from nearby BLE-capable devices, while the challenge-response protocol ensures each unlock session is unique."
        },
        {
          title: "Low Battery Graceful Degradation",
          detail: "When battery voltage drops below a warning threshold, the lock emits warning beeps on each actuation and disables BLE to conserve power. PIN-based unlock continues to work in this degraded mode, ensuring the user is never locked out."
        }
      ],
      tradeoffs: [
        {
          title: "Capacitive vs. Mechanical Keypad",
          detail: "Capacitive keypads look modern, are fully sealed, and have no moving parts to wear out. However, they consume more power than mechanical buttons because the touch controller must periodically scan for touches even in idle mode. For a door lock that is always on, this idle scanning current can be significant."
        },
        {
          title: "BLE Convenience vs. Security Surface",
          detail: "BLE adds tremendous convenience by allowing phone-based unlock without fumbling for keys. However, it introduces a wireless attack surface that does not exist with a purely mechanical lock. Encrypted bonding and challenge-response authentication mitigate most practical attacks, but the BLE stack itself is additional firmware that must be kept secure."
        },
        {
          title: "Motor vs. Solenoid Actuator",
          detail: "A motor-driven mechanism is quieter, more reliable, and provides better position control than a solenoid. However, a solenoid actuates in milliseconds with a single pulse, while a motor needs sustained current for up to a second. For battery life, the difference is negligible since actuation is infrequent."
        },
        {
          title: "Tamper Alarm Sensitivity",
          detail: "An aggressive tamper detection threshold catches real attacks quickly but can trigger false alarms from door vibration, wind, or normal use. The solution is a debouncing algorithm that requires sustained or repeated trigger events before sounding the alarm, trading a small amount of response time for a large reduction in nuisance alerts."
        }
      ]
    }
  },
  {
    id: "esd-3",
    domain: "electronics",
    difficulty: "medium",
    title: "Solar-Powered Environmental Sensor Node",
    description: "Design a wireless sensor node powered by a small solar panel that measures air quality, temperature, humidity, and reports data to a gateway.",
    constraints: [
      "Must operate year-round including winter (low sunlight)",
      "LoRa wireless (range > 2km)",
      "Sensor readings every 5 minutes",
      "IP65 weatherproof enclosure",
      "Total BOM cost under $50"
    ],
    hints: [
      "How do you size the solar panel and battery for worst-case conditions?",
      "What's the power profile of a LoRa transmission?",
      "How do you handle sensor warm-up time vs. power budget?"
    ],
    referenceSolution: {
      summary: "Ultra-low-power MCU with LoRa radio, MPPT solar charging into a LiPo battery, and careful power gating of sensors to minimize average consumption. The air quality sensor's 15-second warm-up period dominates the power cycle, so it is only powered on briefly before each reading. The solar panel and battery are sized for worst-case winter conditions, providing several days of autonomy even with no sunlight.",
      diagram: [
        "\u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "\u2502         Solar-Powered Environmental Sensor Node         \u2502",
        "\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        " \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510   \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510   \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 Solar     \u2502   \u2502 MPPT Charger \u2502   \u2502  LiPo      \u2502",
        " \u2502 Panel 1W  \u2502\u2500\u2500\u25b6\u2502 BQ25570     \u2502\u2500\u2500\u25b6\u2502  2000mAh   \u2502",
        " \u2502 6V        \u2502   \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518   \u2514\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518          \u2502                \u2502",
        "                      \u2502 Regulated      \u2502 Battery",
        "                      \u2502 3.3V           \u2502 Supply",
        "               \u250c\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "               \u2502    MCU (STM32L072)            \u2502",
        "               \u2502    - Deep Sleep <2\u00b5A          \u2502",
        "               \u2502    - RTC Wake every 5 min     \u2502",
        "               \u2514\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2518",
        "                \u2502      \u2502       \u2502       \u2502",
        "          \u250c\u2500\u2500\u2500\u2500\u2500\u2534\u2510  \u250c\u2500\u2500\u2534\u2500\u2500\u2510 \u250c\u2500\u2500\u2500\u2534\u2500\u2510  \u250c\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "          \u2502 Load \u2502  \u2502BME  \u2502 \u2502SGP40\u2502  \u2502 LoRa       \u2502",
        "          \u2502Switch\u2502  \u2502 280 \u2502 \u2502(VOC)\u2502  \u2502 SX1276     \u2502",
        "          \u2514\u2500\u2500\u252c\u2500\u2500\u2500\u2518  \u2514\u2500\u2500\u2500\u2500\u2500\u2518 \u2514\u2500\u2500\u252c\u2500\u2500\u2518  \u2502 +20dBm TX  \u2502",
        "            \u2502 Pwr                \u2502     \u2514\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "            \u2502 Gate               \u2502          \u2502",
        "          \u250c\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2510   \u250c\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "          \u2502 Sensors powered on  \u2502   \u2502 LoRa       \u2502",
        "          \u2502 only during reading \u2502   \u2502 Gateway    \u2502",
        "          \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518   \u2502 (>2km)     \u2502",
        "                                  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518"
      ].join("\n"),
      components: [
        {
          title: "MCU (STM32L072)",
          detail: "An ultra-low-power ARM Cortex-M0+ microcontroller with excellent peripheral support for LoRa communication. Its deep sleep current of under 2\u00b5A with RTC running makes it ideal for duty-cycled sensor nodes, and it has hardware SPI for fast communication with both the LoRa module and sensors."
        },
        {
          title: "LoRa Module (SX1276)",
          detail: "A long-range sub-GHz radio operating at 868/915 MHz with +20dBm transmit power, achieving over 2km range in line-of-sight conditions. Each transmission lasts roughly one second at 40mA, but since it occurs only every 5 minutes, the average current contribution is small."
        },
        {
          title: "Solar Panel (1W, 6V)",
          detail: "A small 1W panel priced around $5 that provides sufficient energy even in winter low-light conditions to keep the battery topped up. The 6V open-circuit voltage is well-suited for the MPPT charge controller input range and provides margin above the LiPo charging voltage."
        },
        {
          title: "MPPT Charge Controller (BQ25570)",
          detail: "A nano-power energy harvesting IC that extracts maximum power from the solar panel by tracking its maximum power point, even in low-light conditions. It harvests 30% more energy than a direct-connection approach and manages LiPo charging with configurable voltage thresholds."
        },
        {
          title: "LiPo Battery (2000mAh)",
          detail: "Provides several days of autonomy without any solar input, ensuring the node survives extended cloudy periods or winter storms. At an average consumption of roughly 150\u00b5A, the 2000mAh capacity provides over 550 days of theoretical operation even without solar recharging."
        },
        {
          title: "BME280 Sensor",
          detail: "A combined temperature, humidity, and barometric pressure sensor in a tiny package with sub-1\u00b5A sleep current. It communicates via I2C and provides factory-calibrated readings, eliminating the need for separate sensors and reducing both BOM cost and board area."
        },
        {
          title: "SGP30/SGP40 Air Quality Sensor",
          detail: "A metal-oxide VOC (volatile organic compound) sensor that provides an air quality index reading. Its 15-second warm-up requirement is the largest power consumer in each measurement cycle, so it is power-gated and only energized briefly before each scheduled reading."
        },
        {
          title: "Power Switch (Load Switch)",
          detail: "A low-leakage MOSFET load switch that completely disconnects sensor power between readings, eliminating the standby current of the air quality sensor. This is critical because the SGP40 draws milliamps even in its idle state, which would quickly drain the battery if left powered."
        }
      ],
      keyDecisions: [
        {
          title: "Power Budget Analysis",
          detail: "Average consumption is approximately 15\u00b5A in sleep plus 40mA for roughly 1 second of LoRa TX every 5 minutes, yielding about 150\u00b5A average. The 2000mAh battery alone provides over 550 days, and the 1W solar panel recharges the battery in 2-3 hours of direct sun, making the energy budget very comfortable."
        },
        {
          title: "Air Quality Sensor Power Gating",
          detail: "The SGP40 warm-up time of 15 seconds at several milliamps is the dominant power cost per measurement cycle. By completely power-gating the sensor via a load switch, the leakage current between readings drops to near zero, saving far more energy than a software sleep mode would."
        },
        {
          title: "LoRa Spreading Factor Selection",
          detail: "SF7 is chosen for shorter packets and lower airtime, which directly reduces power consumption per transmission. Range still exceeds 2km with clear line-of-sight at SF7, and the spreading factor can be increased dynamically if the gateway reports missed packets."
        },
        {
          title: "Compact Binary Payload",
          detail: "Sensor data is packed into a compact binary payload rather than verbose JSON or text formats. This minimizes LoRa airtime (and thus power consumption), since each additional byte at low spreading factors adds measurable transmission time."
        },
        {
          title: "Winter Sizing with MPPT",
          detail: "The solar panel and battery are sized for worst-case winter conditions with only 1-2 hours of weak sunlight per day. The BQ25570 MPPT controller extracts usable energy even from very low light levels, ensuring the battery stays above critical thresholds year-round."
        }
      ],
      tradeoffs: [
        {
          title: "MPPT Controller Cost vs. Energy Gain",
          detail: "The BQ25570 adds $3-4 to the BOM but harvests roughly 30% more solar energy than a simple direct-charging circuit. For a year-round outdoor deployment where winter energy is the bottleneck, this extra harvesting efficiency is the difference between reliable operation and dead batteries."
        },
        {
          title: "Air Quality vs. Power Budget",
          detail: "The SGP40 warm-up period dominates each measurement cycle's power consumption. In a low-battery scenario, the node could skip air quality readings entirely and report only temperature, humidity, and pressure at a fraction of the power cost, gracefully degrading functionality to preserve uptime."
        },
        {
          title: "Spreading Factor vs. Power",
          detail: "Higher LoRa spreading factors increase range exponentially but also increase airtime and power consumption exponentially. SF7 provides over 2km range in clear conditions and keeps airtime under 100ms, while SF12 would extend range to 10+km but at 32x the airtime and power cost."
        },
        {
          title: "Conformal Coating vs. Repairability",
          detail: "Applying conformal coating to the PCB protects the electronics from moisture ingress and condensation inside the IP65 enclosure. However, it makes board-level repairs and debugging extremely difficult, so it is typically applied only to production units after validation is complete."
        }
      ]
    }
  },
  {
    id: "esd-4",
    domain: "electronics",
    difficulty: "medium",
    title: "Motor Speed Controller (ESC)",
    description: "Design an electronic speed controller for a brushless DC motor used in a drone or RC vehicle.",
    constraints: [
      "Support 3-phase BLDC motors up to 2200KV",
      "Input voltage: 3S-4S LiPo (11.1V - 16.8V)",
      "Continuous current: 30A, burst: 45A",
      "PWM input from flight controller (1000-2000\u00b5s)",
      "Regenerative braking capability"
    ],
    hints: [
      "How do you detect rotor position without Hall sensors?",
      "What MOSFETs can handle 30A continuous?",
      "How do you prevent shoot-through in the H-bridge?"
    ],
    referenceSolution: {
      summary: "3-phase MOSFET bridge driven by a dedicated motor control MCU using back-EMF sensing for sensorless commutation and synchronous rectification for braking. The firmware implements six-step trapezoidal commutation with zero-crossing detection on the undriven phase, while hardware dead-time insertion prevents destructive shoot-through in the bridge. Thermal management relies on copper pours and heatsinking to dissipate the approximately 4.5W of conduction losses at full load.",
      diagram: [
        "\u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "\u2502          Motor Speed Controller (ESC)                  \u2502",
        "\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        " \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510    \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 3S-4S     \u2502    \u2502  Input Filter                     \u2502",
        " \u2502 LiPo      \u2502\u2500\u2500\u2500\u25b6\u2502  470\u00b5F Low-ESR + TVS Diode       \u2502",
        " \u2502 11-16.8V  \u2502    \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518                \u2502 V_BAT",
        "      \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "      \u2502         3-Phase MOSFET Bridge           \u2502",
        "      \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2510   \u250c\u2500\u2500\u2500\u2500\u2500\u2510   \u250c\u2500\u2500\u2500\u2500\u2500\u2510         \u2502",
        "      \u2502  \u2502Hi-A\u2502   \u2502Hi-B\u2502   \u2502Hi-C\u2502  N-ch  \u2502",
        "      \u2502  \u2514\u2500\u252c\u2500\u2500\u2500\u2518   \u2514\u2500\u252c\u2500\u2500\u2500\u2518   \u2514\u2500\u252c\u2500\u2500\u2500\u2518  FETs  \u2502",
        "      \u2502    \u2502 PhA     \u2502 PhB     \u2502 PhC        \u2502",
        "      \u2502  \u250c\u2500\u2534\u2500\u2500\u2500\u2510   \u250c\u2500\u2534\u2500\u2500\u2500\u2510   \u250c\u2500\u2534\u2500\u2500\u2500\u2510         \u2502",
        "      \u2502  \u2502Lo-A\u2502   \u2502Lo-B\u2502   \u2502Lo-C\u2502  5m\u03a9  \u2502",
        "      \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2518   \u2514\u2500\u2500\u2500\u2500\u2500\u2518   \u2514\u2500\u2500\u2500\u2500\u2500\u2518  Rds  \u2502",
        "      \u2514\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "           \u2502        \u2502        \u2502  3-Phase Output",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502         BLDC Motor                   \u2502",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510   Gate     \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502 MCU (STM32G431) \u2502\u2500\u2500\u2500Drive\u2500\u2500\u25b6\u2502 IR2110 x3   \u2502",
        "  \u2502 - Back-EMF ADC  \u2502   Signals  \u2502 Bootstrap   \u2502",
        "  \u2502 - HW Dead Time  \u2502            \u2502 Gate Driver \u2502",
        "  \u2502 - PWM 16-24kHz  \u2502            \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "  \u2514\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "      \u2502     \u2502",
        "  \u250c\u2500\u2500\u2500\u2534\u2500\u2510 \u250c\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502 PWM \u2502 \u2502 Current Sense \u2502",
        "  \u2502 In  \u2502 \u2502 1m\u03a9 shunt +  \u2502",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2518 \u2502 op-amp (OCP) \u2502",
        "  Flight   \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "  Ctrl"
      ].join("\n"),
      components: [
        {
          title: "MCU (STM32G431)",
          detail: "A motor-control-optimized microcontroller with hardware timers for precise 6-step commutation or field-oriented control, plus fast 12-bit ADCs for real-time back-EMF sampling. Its advanced timer peripherals support complementary PWM outputs with hardware dead-time insertion, which is essential for preventing MOSFET shoot-through."
        },
        {
          title: "3-Phase MOSFET Bridge (6x IRFH5015)",
          detail: "Six N-channel MOSFETs arranged as three half-bridges, each rated for 30A continuous with only 5m\u03a9 Rds_on. N-channel devices are used on both high and low sides for their superior conductivity compared to P-channel alternatives, though the high-side FETs require bootstrap gate drivers."
        },
        {
          title: "Gate Drivers (IR2110)",
          detail: "High-side and low-side bootstrap gate drivers that provide the voltage boost needed to fully turn on the high-side N-channel MOSFETs. They include hardware dead-time control and can source enough current to switch the MOSFET gates quickly, minimizing the lossy transition period during switching."
        },
        {
          title: "Current Sense (Low-Side Shunt + Op-Amp)",
          detail: "A 1m\u03a9 shunt resistor on the low-side return path measures motor current via a high-bandwidth op-amp. This provides both overcurrent protection (hardware comparator for fast shutdown) and real-time current feedback for advanced control algorithms like FOC."
        },
        {
          title: "Voltage Regulator (5V Buck + 3.3V LDO)",
          detail: "A two-stage power supply that steps the battery voltage down to 5V for the gate drive bootstrap circuits, then further to 3.3V for the MCU and logic. The 5V rail must be clean and well-decoupled since gate drive noise can couple back into the MCU's analog measurements."
        },
        {
          title: "Input Filter (Bulk Caps + TVS)",
          detail: "A 470\u00b5F low-ESR electrolytic capacitor bank absorbs the pulsating current drawn by the PWM switching, while a TVS diode clamps voltage spikes from inductive kickback. Without adequate input filtering, the high di/dt of motor switching would create destructive voltage spikes on the battery bus."
        },
        {
          title: "Thermistor (NTC on Heatsink)",
          detail: "An NTC thermistor mounted on the MOSFET heatsink provides thermal feedback to the MCU. When temperature exceeds a safe threshold, the firmware progressively reduces maximum current (thermal throttling) or shuts down entirely to prevent MOSFET damage."
        }
      ],
      keyDecisions: [
        {
          title: "Sensorless Back-EMF Commutation",
          detail: "Rotor position is detected by monitoring the back-EMF zero-crossing on the undriven motor phase, eliminating the cost and reliability concerns of Hall-effect sensors. This works well above a minimum RPM threshold; at startup, a special open-loop ramp sequence is used to spin the motor up to the detection threshold."
        },
        {
          title: "Hardware Dead-Time Insertion",
          detail: "The MCU's timer hardware inserts a 200-500ns dead time between turning off one MOSFET and turning on the complementary one in the same half-bridge. This prevents shoot-through (both FETs on simultaneously) which would create a direct short across the battery, potentially destroying the MOSFETs instantly."
        },
        {
          title: "N-Channel High-Side FETs with Bootstrap",
          detail: "Using N-channel MOSFETs on both high and low sides gives significantly lower Rds_on (and thus lower heat) than P-channel alternatives at the same price point. The trade-off is needing bootstrap gate drivers to generate a gate voltage above the source terminal of the high-side FETs."
        },
        {
          title: "Conduction Loss Budget",
          detail: "At 30A continuous through 6 FETs at 5m\u03a9 each, total conduction losses are approximately 4.5W. This heat must be dissipated through copper pours on the PCB, thermal vias, and possibly an aluminum heatsink plate, making thermal design a critical aspect of the layout."
        },
        {
          title: "PWM Frequency Selection (16-24 kHz)",
          detail: "The switching frequency is chosen above the audible range to eliminate motor whine, while keeping switching losses reasonable. Higher frequencies produce smoother torque but increase FET switching losses and EMI, so 16-24 kHz represents the practical sweet spot for this power level."
        }
      ],
      tradeoffs: [
        {
          title: "Sensorless vs. Hall Sensor Commutation",
          detail: "Sensorless commutation is cheaper, more reliable (no sensor wires to break), and saves board space. However, it struggles at very low RPM where back-EMF is too weak to detect, requiring a startup sequence that produces uneven torque. Hall sensors provide position information at all speeds but add cost and failure points."
        },
        {
          title: "Six-Step vs. Field-Oriented Control",
          detail: "Six-step trapezoidal commutation is far simpler to implement and debug, needing only zero-crossing detection. FOC (field-oriented control) produces smoother torque with less ripple and higher efficiency, but requires real-time Park/Clarke transforms, PI controllers, and accurate current sensing \u2014 significantly more firmware complexity."
        },
        {
          title: "MOSFET Rds_on vs. Gate Charge",
          detail: "Lower Rds_on MOSFETs generate less heat at high currents but typically have higher gate charge, meaning they switch slower and incur more switching losses. For a 30A ESC at 16-24 kHz, conduction losses dominate, so a lower Rds_on is generally preferred even at the cost of slightly more switching loss."
        },
        {
          title: "Higher PWM Frequency Trade-off",
          detail: "Increasing PWM frequency above 24 kHz further reduces audible noise and produces smoother current waveforms. However, switching losses scale linearly with frequency, and EMI becomes more challenging to manage. At this power level, the additional switching losses can meaningfully reduce efficiency."
        },
        {
          title: "Regenerative Braking Complexity",
          detail: "Regenerative braking returns kinetic energy to the battery by using the motor as a generator, improving overall efficiency. However, if the battery is already fully charged, the regenerated energy has nowhere to go and can overcharge the pack. A voltage clamp or dump resistor is needed as a safety valve, adding components and control logic."
        }
      ]
    }
  },
  {
    id: "esd-5",
    domain: "electronics",
    difficulty: "hard",
    title: "Software-Defined Radio Receiver",
    description: "Design a wideband SDR receiver that can tune from 1 MHz to 1.7 GHz and digitize RF signals for processing by a host computer.",
    constraints: [
      "Frequency range: 1 MHz \u2013 1.7 GHz",
      "Bandwidth: at least 2 MHz instantaneous",
      "Dynamic range: > 70 dB",
      "USB 2.0 interface to host PC",
      "Total BOM under $30"
    ],
    hints: [
      "Look at the RTL-SDR architecture as a starting point",
      "What does the tuner chip do vs. the ADC/demodulator?",
      "How do you handle the massive frequency range?"
    ],
    referenceSolution: {
      summary: "Superheterodyne architecture using a silicon TV tuner IC as the RF frontend, down-converting to a low IF that is digitized by a DVB-T demodulator chip repurposed as a raw ADC. The R820T2 tuner handles the challenging RF work of filtering, amplifying, and mixing signals across the entire 24-1766 MHz range, while the RTL2832U streams raw I/Q samples to the host over USB 2.0 for software demodulation. Below 24 MHz, a direct sampling mode bypasses the tuner entirely, feeding RF straight into the ADC input.",
      diagram: [
        "\u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "\u2502          Software-Defined Radio Receiver              \u2502",
        "\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        "  Antenna",
        "    \u2502",
        " \u250c\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 SMA      \u2502   \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 + ESD    \u2502   \u2502  R820T2 Tuner IC (24-1766 MHz)   \u2502",
        " \u2502 + Bias-T \u2502\u2500\u2500\u25b6\u2502  \u250c\u2500\u2500\u2500\u2500\u2510 \u250c\u2500\u2500\u2500\u2500\u2500\u2510 \u250c\u2500\u2500\u2500\u2510 \u250c\u2500\u2500\u2500\u2500\u2510 \u2502",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518   \u2502  \u2502LNA \u2502\u2500\u25b6\u2502Track\u2502\u2500\u25b6\u2502Mix\u2502\u2500\u25b6\u2502 IF \u2502 \u2502",
        "                  \u2502  \u2514\u2500\u2500\u2500\u2500\u2518 \u2502Filt \u2502 \u2514\u2500\u252c\u2500\u2518 \u2502Filt\u2502 \u2502",
        "                  \u2502         \u2514\u2500\u2500\u2500\u2500\u2500\u2518   \u2502   \u2514\u2500\u252c\u2500\u2500\u2518 \u2502",
        "  Direct Sample   \u2502  \u250c\u2500\u2500\u2500\u2510       \u2502     \u2502     \u2502",
        "  Path (HF)       \u2502  \u2502VCO\u2502\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518     \u2502     \u2502",
        "    \u2502             \u2502  \u2502PLL\u2502             \u2502     \u2502",
        "    \u2502             \u2502  \u2514\u2500\u2500\u2500\u2518             \u2502     \u2502",
        "    \u2502             \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u253c\u2500\u2500\u2500\u2500\u2500\u2518",
        "    \u2502                  I2C ctrl      \u2502 IF out",
        "    \u2502             \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "    \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u25b6\u2502  RTL2832U Demodulator           \u2502",
        "                  \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2510 \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510 \u250c\u2500\u2500\u2500\u2500\u2510  \u2502",
        "                  \u2502  \u2502 8-bit\u2502\u2500\u25b6\u2502 DSP   \u2502\u2500\u25b6\u2502 USB\u2502  \u2502",
        "                  \u2502  \u2502 ADC  \u2502 \u2502 I/Q   \u2502 \u2502 2.0\u2502  \u2502",
        "                  \u2502  \u25023.2MSP\u2502 \u2502samples\u2502 \u2514\u2500\u2500\u2500\u2500\u2518  \u2502",
        "                  \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2518 \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518    \u2502    \u2502",
        "                  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2518",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510                         \u2502 USB",
        "  \u2502 28.8 MHz    \u2502  Ref clk to both      \u2502",
        "  \u2502 Crystal     \u2502\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518               \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "                                \u2502 Host PC \u2502",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510               \u2502 GNU     \u2502",
        "  \u2502 3.3V LDO    \u2502               \u2502 Radio / \u2502",
        "  \u2502 (Low Noise) \u2502               \u2502 SDR#    \u2502",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518               \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518"
      ].join("\n"),
      components: [
        {
          title: "RF Tuner IC (R820T2)",
          detail: "A PLL-based silicon TV tuner covering 24-1766 MHz that integrates an LNA, tracking bandpass filters, mixer, VCO, and IF filter in a single IC. It performs the entire superheterodyne down-conversion from RF to a low intermediate frequency, controlled via I2C commands that set the tuning frequency and gain."
        },
        {
          title: "ADC/Demodulator (RTL2832U)",
          detail: "Originally a DVB-T television demodulator chip, repurposed in raw mode as an 8-bit ADC at 3.2 MSPS with a built-in USB 2.0 interface. It also serves as the I2C master for controlling the R820T2 tuner, making the two-chip combination a complete receiver that streams raw I/Q samples to the host computer."
        },
        {
          title: "Crystal Oscillator (28.8 MHz)",
          detail: "A single 28.8 MHz reference crystal provides the clock source for both the tuner's PLL synthesizer and the RTL2832U's sampling clock. The accuracy of this crystal directly determines frequency accuracy of the receiver; a standard crystal provides roughly \u00b130 ppm, while a TCXO upgrade to \u00b11 ppm costs only $2 more."
        },
        {
          title: "RF Input (SMA + ESD + Bias-Tee)",
          detail: "An SMA connector provides a standard 50-ohm interface for connecting antennas. ESD protection diodes guard the sensitive tuner input from static discharge, and an optional bias-tee circuit can supply DC power up the coax cable to active antennas or preamplifiers."
        },
        {
          title: "Optional LNA/Filter Stage",
          detail: "A wideband low-noise amplifier and switchable bandpass filter bank can be added before the tuner to improve sensitivity in specific frequency bands. This is optional because the R820T2 has a built-in LNA, but an external LNA improves noise figure by 2-3 dB for weak signal reception."
        },
        {
          title: "Power Supply (3.3V Low-Noise LDO)",
          detail: "A low-dropout regulator converting USB 5V to a clean 3.3V supply with low output noise (under 15\u00b5Vrms). RF circuits are extremely sensitive to power supply noise, which would appear as spurious signals in the received spectrum, so a low-noise LDO is essential rather than a switching regulator."
        },
        {
          title: "USB Connector and ESD Protection",
          detail: "A USB Type-B or Micro-USB connector with ESD protection TVS diodes on the data lines. The USB 2.0 High-Speed interface provides 480 Mbps of bandwidth, of which the SDR uses roughly 50 Mbps for streaming 8-bit I/Q samples at 3.2 MSPS."
        }
      ],
      keyDecisions: [
        {
          title: "R820T2 for RF Frontend",
          detail: "The R820T2 handles the hardest part of wideband receiver design \u2014 tuning across a 1700 MHz range with integrated LNA, tracking filters, and mixer \u2014 all in a single $2 chip. Its TV tuner heritage means it was designed for high-volume consumer production, keeping costs extremely low while still achieving respectable RF performance."
        },
        {
          title: "Direct Sampling Below 24 MHz",
          detail: "For frequencies below the R820T2's 24 MHz minimum, signals are fed directly into the RTL2832U's ADC input, bypassing the tuner entirely. Performance in this mode is lower (no LNA, no filtering, limited by the ADC's Nyquist bandwidth), but it extends coverage down to 1 MHz for HF radio reception."
        },
        {
          title: "8-Bit ADC Dynamic Range Enhancement",
          detail: "The 8-bit ADC theoretically provides only 48 dB of dynamic range, but dithering (adding small amounts of noise) and oversampling in software can push the effective dynamic range above 70 dB. This is sufficient for most amateur radio and monitoring applications, though not for professional use where 12-14 bit ADCs are standard."
        },
        {
          title: "Usable Bandwidth",
          detail: "The 3.2 MSPS sample rate yields approximately 2.4 MHz of usable bandwidth after the edges of the Nyquist band are rolled off by anti-aliasing filters. This is wide enough to capture an entire FM broadcast channel or multiple narrowband signals simultaneously."
        },
        {
          title: "Software Demodulation Architecture",
          detail: "All demodulation (AM, FM, SSB, digital modes) is performed in software on the host PC using tools like GNU Radio or SDR#. This makes the hardware extremely flexible since new modulation schemes can be supported with a software update rather than hardware changes."
        }
      ],
      tradeoffs: [
        {
          title: "8-Bit vs. Higher Resolution ADC",
          detail: "The 8-bit ADC in the RTL2832U keeps cost under $30 but limits dynamic range, meaning a strong signal can mask nearby weak signals. A 12 or 14-bit ADC (as in more expensive SDRs like the Airspy) provides 20-30 dB more dynamic range but costs 5-10x more."
        },
        {
          title: "USB 2.0 Bandwidth Limitation",
          detail: "USB 2.0 limits the maximum streaming rate to about 3.2 MSPS at 8 bits, constraining instantaneous bandwidth to roughly 2.4 MHz. USB 3.0 would allow 10-20x wider bandwidth, but the USB 3.0 interface chips cost significantly more and the RTL2832U only supports USB 2.0."
        },
        {
          title: "Single-Conversion Image Frequency",
          detail: "The single-conversion superheterodyne architecture is susceptible to image frequencies, where signals at the mirror frequency of the IF can appear as false signals. The R820T2's integrated tracking filters provide reasonable image rejection, but a dual-conversion architecture would be better \u2014 at much higher cost and complexity."
        },
        {
          title: "No Hardware AGC in Raw Mode",
          detail: "Running the RTL2832U in raw I/Q mode disables its built-in automatic gain control, which was designed for DVB-T demodulation. Software AGC must be implemented on the host, but it reacts slower than hardware AGC and can allow brief signal clipping before adjusting gain."
        },
        {
          title: "Crystal Accuracy vs. Cost",
          detail: "The standard 28.8 MHz crystal provides roughly \u00b130 ppm frequency accuracy, which means a signal at 1 GHz could appear up to 30 kHz off-frequency. A TCXO upgrade costs only $2 more and improves accuracy to \u00b11 ppm, making it worthwhile for any application requiring precise frequency measurement."
        }
      ]
    }
  },
  {
    id: "esd-6",
    domain: "electronics",
    difficulty: "hard",
    title: "FPGA-Based Video Processing Pipeline",
    description: "Design an FPGA-based system that ingests live video from a camera sensor, performs real-time image processing, and outputs to HDMI.",
    constraints: [
      "1080p input at 30fps minimum",
      "MIPI CSI-2 camera interface (2-lane)",
      "HDMI 1.4 output",
      "Real-time processing: edge detection, color correction, or object highlighting",
      "Latency from input to display < 3 frames"
    ],
    hints: [
      "How much memory bandwidth does 1080p raw video need?",
      "Where do you buffer frames \u2014 on-chip or external DDR?",
      "How do you pipeline processing to meet timing?"
    ],
    referenceSolution: {
      summary: "Mid-range FPGA with MIPI D-PHY input, DDR3 frame buffer, pipelined image processing cores, and HDMI transmitter \u2014 all connected via AXI streaming interfaces. The video pipeline processes one pixel per clock cycle at the 148.5 MHz pixel clock, with triple buffering in DDR3 to decouple camera input, processing, and display output timing. All processing stages use AXI-Stream for standardized handshaking with backpressure support.",
      diagram: [
        "\u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "\u2502         FPGA Video Processing Pipeline                 \u2502",
        "\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        " \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510   MIPI    \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 IMX219   \u2502  CSI-2  \u2502         FPGA (Artix-7 / ECP5)      \u2502",
        " \u2502 Camera   \u2502\u2500\u2500\u2500\u2500\u2500\u2500\u25b6\u2502                                    \u2502",
        " \u2502 1080p30  \u2502 2-lane  \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  AXI-S  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510 \u2502",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518         \u2502  \u2502 MIPI   \u2502\u2500\u2500\u2500\u2500\u2500\u25b6\u2502Debayer \u2502 \u2502",
        "                      \u2502  \u2502 D-PHY  \u2502       \u2502 (Bayer \u2502 \u2502",
        "                      \u2502  \u2502 RX     \u2502       \u2502 to RGB)\u2502 \u2502",
        "                      \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518       \u2514\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2518 \u2502",
        "                      \u2502       \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2510    \u2502",
        "                      \u2502       \u2502 White Balance  \u2502    \u2502",
        "                      \u2502       \u2502 + Color Corr.  \u2502    \u2502",
        "                      \u2502       \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518    \u2502",
        " \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510       \u2502       \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510    \u2502",
        " \u2502 DDR3     \u2502       \u2502       \u2502 Edge Detection \u2502    \u2502",
        " \u2502 256-     \u2502\u25c0\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u25b6\u2502 / Processing   \u2502    \u2502",
        " \u2502 512MB    \u2502 Frame         \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518    \u2502",
        " \u2502 (Frame   \u2502 Buffer   \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510      \u2502",
        " \u2502  Buffer) \u2502 R/W     \u2502 DDR3 Controller  \u2502      \u2502",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518         \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518      \u2502",
        "                      \u2502       \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510    \u2502",
        "                      \u2502       \u2502 HDMI TX        \u2502    \u2502",
        "                      \u2502       \u2502 (TMDS / ADV7511)\u2502\u2500\u2500\u2500\u25b6 HDMI",
        "                      \u2502       \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518    \u2502",
        "                      \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        " \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 Power: 1.0V core, 1.8V I/O, 2.5V MIPI,         \u2502",
        " \u2502        3.3V DDR3, 5V HDMI                       \u2502",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518"
      ].join("\n"),
      components: [
        {
          title: "FPGA (Xilinx Artix-7 or Lattice ECP5)",
          detail: "A mid-range FPGA with sufficient logic cells (15K-50K LUTs) for the video pipeline, LVDS I/O for MIPI reception, and a DDR3 memory controller IP core. The Artix-7 offers excellent tooling with Vivado, while the ECP5 is cheaper and has an open-source toolchain (Yosys/nextpnr)."
        },
        {
          title: "Camera Sensor (IMX219)",
          detail: "An 8-megapixel Sony sensor commonly used in Raspberry Pi cameras, outputting 1080p30 via a 2-lane MIPI CSI-2 interface. Its widespread availability means proven interface designs and driver code exist, significantly reducing development risk."
        },
        {
          title: "MIPI D-PHY Receiver",
          detail: "Deserializes the high-speed differential MIPI lanes into parallel pixel data for the FPGA pipeline. This can be implemented in FPGA fabric using LVDS receivers (tricky timing closure) or via a dedicated deserializer IC that outputs a simpler parallel interface."
        },
        {
          title: "DDR3 SDRAM (256MB-512MB)",
          detail: "External memory for frame buffering, storing 2-3 complete frames for triple buffering that decouples the camera, processing, and display timing domains. At 1080p with 3 bytes per pixel, each frame is roughly 6MB, so 256MB provides enormous headroom for multiple buffers and intermediate processing results."
        },
        {
          title: "DDR3 Controller (FPGA IP Core)",
          detail: "An FPGA IP core that handles all DDR3 protocol complexity including refresh timing, bank management, and read/write arbitration. This is typically generated by the FPGA vendor's memory interface generator tool, which handles the intricate timing calibration required for reliable DDR3 operation."
        },
        {
          title: "Image Processing Pipeline",
          detail: "A chain of pipelined processing blocks: Bayer demosaicing converts raw sensor data to RGB, white balance corrects color temperature, color correction applies a 3x3 matrix transform, and edge detection uses a Sobel or Laplacian kernel. All stages use AXI-Stream interfaces for standardized flow control."
        },
        {
          title: "HDMI Transmitter",
          detail: "Either direct TMDS encoding from FPGA I/O pins (using 4 high-speed serializer outputs) or an external HDMI transmitter IC like the ADV7511. Direct TMDS saves components but requires careful PCB signal integrity design, while the external IC is easier to implement and handles HDCP and EDID negotiation."
        },
        {
          title: "Multi-Rail Power Supply",
          detail: "Five separate voltage rails are needed: 1.0V for FPGA core logic, 1.8V for I/O banks, 2.5V for MIPI interface, 3.3V for DDR3, and 5V for HDMI. A PMIC (power management IC) or cascaded regulators with proper sequencing are required since the FPGA mandates specific power-up order."
        }
      ],
      keyDecisions: [
        {
          title: "DDR3 Bandwidth Headroom",
          detail: "1080p30 raw video requires approximately 186 MB/s of memory bandwidth (1920 x 1080 x 3 bytes x 30fps). DDR3 provides 3-6 GB/s of bandwidth, giving 15-30x headroom for simultaneous read and write streams, intermediate buffers, and processing access patterns."
        },
        {
          title: "Triple Buffering Strategy",
          detail: "The camera writes to frame N, the processing pipeline reads from frame N-1, and the HDMI output displays frame N-2. This triple buffering scheme ensures that no two consumers access the same frame simultaneously, eliminating tearing artifacts and allowing each stage to run at its own pace."
        },
        {
          title: "One Pixel Per Clock Pipeline",
          detail: "All processing stages are designed to accept and produce one pixel per clock cycle at the 148.5 MHz pixel clock needed for 1080p60. This fully pipelined architecture maintains constant throughput with deterministic latency, using line buffers (stored in BRAM) for operations that need neighboring pixels."
        },
        {
          title: "AXI-Stream Interconnect",
          detail: "Using AXI-Stream between pipeline stages provides standardized flow control with backpressure (TREADY/TVALID handshaking). This means each processing block can stall the pipeline if it needs more time, and new processing stages can be inserted or removed without redesigning the datapath."
        },
        {
          title: "Bayer Demosaicing First",
          detail: "The Bayer-to-RGB conversion is placed as the first pipeline stage because the IMX219 (like most image sensors) outputs raw Bayer-pattern data rather than full RGB. All subsequent processing stages work on full RGB pixels, simplifying their design."
        }
      ],
      tradeoffs: [
        {
          title: "On-Chip BRAM vs. External DDR",
          detail: "The Artix-7 has roughly 200KB of on-chip BRAM, enough for line buffers (a few lines of pixels for kernel operations) but far too small for full frame buffers. External DDR3 adds cost, board complexity, and a complex controller IP, but is essential for any application requiring random access to full frames."
        },
        {
          title: "MIPI in Fabric vs. External Deserializer",
          detail: "Implementing MIPI D-PHY reception in FPGA fabric is cheaper (no extra IC) but extremely timing-sensitive, requiring careful I/O placement and clock-domain crossing design. An external deserializer chip like the TC358748 costs $3-5 but presents a simple parallel interface that is much easier to integrate reliably."
        },
        {
          title: "Direct TMDS vs. External HDMI IC",
          detail: "Generating TMDS signals directly from FPGA I/O pins saves the $5-8 cost of an external HDMI transmitter and reduces board area. However, it requires high-speed serializers, careful impedance-controlled routing, and does not support HDCP or advanced EDID negotiation that the external IC handles automatically."
        },
        {
          title: "Processing Complexity vs. FPGA Size",
          detail: "Simple processing (color correction, edge detection) fits easily on a mid-range FPGA. More complex algorithms like CNN-based object detection require a much larger FPGA (or a Zynq with ARM cores for control), pushing costs from $20-30 to $100+ and significantly increasing power consumption and design complexity."
        },
        {
          title: "Artix-7 vs. ECP5",
          detail: "The Xilinx Artix-7 costs $20-30 in quantity and has excellent commercial tooling (Vivado) with abundant IP cores and documentation. The Lattice ECP5 is cheaper ($8-15) and has an open-source toolchain, but has fewer resources, less documentation, and a smaller community for video-specific designs."
        }
      ]
    }
  },
  {
    id: "esd-7",
    domain: "electronics",
    difficulty: "easy",
    title: "USB Power Delivery Charger",
    description: "Design a USB-C charger supporting USB Power Delivery (PD) protocol with multiple voltage outputs.",
    constraints: [
      "Output: 5V/3A, 9V/3A, 15V/3A, 20V/5A (100W max)",
      "Universal AC input (100-240V, 50/60Hz)",
      "Efficiency > 90% at full load",
      "Size target: pocket-friendly (< 100cm\u00b3)",
      "Safety: OVP, OCP, OTP, short circuit protection"
    ],
    hints: [
      "What power supply topology works best at 100W in a small form factor?",
      "How does USB PD negotiation work?",
      "How do you switch between output voltages safely?"
    ],
    referenceSolution: {
      summary: "Active-clamp flyback or LLC resonant converter with GaN FETs for high efficiency in a small package, controlled by a USB PD controller IC that handles protocol negotiation. GaN transistors switch 3-5x faster than silicon, enabling operating frequencies of 300-500 kHz that dramatically shrink the transformer and filter components. The USB PD controller manages all protocol handshaking and instructs the power stage to adjust its output voltage when a device requests a different power profile.",
      diagram: [
        "\u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "\u2502              USB Power Delivery Charger               \u2502",
        "\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        " AC IN          ======= ISOLATION BARRIER =======",
        " 100-240V                    \u2502",
        "    \u2502                        \u2502",
        " \u250c\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 EMI Filter\u2502  \u2502 Bridge \u2502  \u2502  \u2502 Sync     \u2502  \u2502 Output \u2502",
        " \u2502 CM Choke  \u2502\u2500\u25b6\u2502 Rect + \u2502  \u2502  \u2502 Rectifier\u2502\u2500\u25b6\u2502 Filter \u2502",
        " \u2502 X/Y Caps  \u2502  \u2502 PFC    \u2502  \u2502  \u2502 (SR FET) \u2502  \u2502 Lo-ESR \u2502",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2514\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2518  \u2502  \u2514\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2518  \u2514\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2518",
        "                   \u2502 DC Bus  \u2502       \u2502           \u2502",
        "              \u250c\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2510  \u2502  \u250c\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2510",
        "              \u2502 GaN FET\u2502  \u2502  \u2502 Transformer\u2502  \u2502 USB PD \u2502",
        "              \u2502 Primary\u2502\u2500\u2500\u2534\u2500\u25b6\u2502 HF Planar  \u2502  \u2502 Ctrl   \u2502",
        "              \u2502 Switch \u2502     \u2502 Ferrite    \u2502  \u2502 CYPD   \u2502",
        "              \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518     \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2502 3177   \u2502",
        "                                          \u2514\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2518",
        "              \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510      \u2502",
        "              \u2502 Feedback Loop   \u2502      \u2502 CC/PD",
        "              \u2502 Opto + TL431 /  \u2502\u25c0\u2500\u2500\u2500\u2500\u2500\u2518 Negotiation",
        "              \u2502 Primary-side    \u2502",
        "              \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "                                    \u2502 USB-C  \u2502",
        "              \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u2502 Port   \u2502",
        "              \u2502 Protection      \u2502  \u2502 5-20V  \u2502",
        "              \u2502 OVP/OCP/OTP/SC  \u2502\u2500\u25b6\u2502 up to  \u2502",
        "              \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2502 100W   \u2502",
        "                                    \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518"
      ].join("\n"),
      components: [
        {
          title: "EMI Filter",
          detail: "A common-mode choke with X and Y safety capacitors that suppresses conducted electromagnetic interference from the high-frequency switching. This filter is mandatory for regulatory compliance (FCC/CE) and prevents the charger's switching noise from propagating back into the AC mains."
        },
        {
          title: "Bridge Rectifier + Active PFC",
          detail: "A diode bridge rectifies AC to DC, followed by an active power factor correction boost stage that shapes the input current to be sinusoidal and in-phase with the voltage. PFC is required by regulation (EN 61000-3-2) for power supplies above 75W and also produces a stable DC bus voltage for the main converter."
        },
        {
          title: "Primary Switch (GaN FET, e.g., Navitas NV6128)",
          detail: "A gallium nitride transistor that switches 3-5x faster than silicon MOSFETs with much lower switching losses. This enables operating frequencies of 300-500 kHz, which directly reduces the size of the transformer and output filter components, making the pocket-friendly form factor achievable."
        },
        {
          title: "Transformer (Planar or High-Frequency Ferrite)",
          detail: "A high-frequency transformer providing galvanic isolation between the mains-connected primary and the safety-rated secondary. At 300-500 kHz, the transformer core can be much smaller than at 50-100 kHz, and a planar design using PCB windings further reduces height and improves manufacturing consistency."
        },
        {
          title: "Secondary Rectifier (Synchronous Rectification)",
          detail: "Low Rds_on MOSFETs on the secondary side replace traditional diodes, reducing rectification losses from roughly 1W to 0.2W at full load. The synchronous rectification controller times the MOSFET switching to the transformer waveform, and the efficiency gain is critical for achieving the 90% target."
        },
        {
          title: "Output Filter (Low-ESR Capacitors)",
          detail: "Ceramic and electrolytic capacitors filter the pulsating rectified output into a smooth DC voltage with low ripple. Low-ESR ceramic capacitors handle the high-frequency ripple components while bulk electrolytics provide energy storage for transient load steps during voltage transitions."
        },
        {
          title: "USB PD Controller (Cypress CYPD3177)",
          detail: "A dedicated IC that handles all USB Power Delivery protocol negotiation over the CC (Configuration Channel) lines of the USB-C connector. When a device requests a specific voltage (5V, 9V, 15V, or 20V), the controller communicates this to the power stage feedback loop to adjust the output accordingly."
        },
        {
          title: "Feedback/Regulation (Optocoupler + TL431)",
          detail: "An optocoupler provides isolated feedback from the secondary (output) side to the primary controller, while a TL431 precision reference sets the regulation point. This secondary-side regulation achieves tight load regulation (\u00b11%), and the PD controller adjusts the TL431 reference to change output voltage."
        },
        {
          title: "Protection Circuits (OVP, OCP, OTP, SC)",
          detail: "Overvoltage protection (zener + crowbar SCR) prevents dangerous output voltages if the feedback loop fails. Overcurrent protection uses a sense resistor, overtemperature uses an NTC thermistor, and short-circuit protection uses hiccup-mode restart. These are essential for safety certification (UL/IEC 62368)."
        }
      ],
      keyDecisions: [
        {
          title: "GaN over Silicon MOSFETs",
          detail: "GaN FETs switch 3-5x faster than silicon with near-zero reverse recovery, enabling the 300-500 kHz switching frequency that is key to miniaturization. Although GaN costs 2-3x more per transistor, the savings in smaller magnetics and capacitors often offset the semiconductor cost at the system level."
        },
        {
          title: "Active-Clamp Flyback at 100W",
          detail: "The active-clamp flyback topology is simpler than an LLC resonant converter (single magnetic component, simpler control loop) while achieving comparable efficiency when paired with GaN. At 100W it operates near the upper limit of flyback topologies, but GaN's fast switching keeps the transformer core from saturating."
        },
        {
          title: "USB PD Controller Handles Protocol",
          detail: "The CYPD3177 abstracts away all the complexity of USB PD negotiation (BMC signaling, power data objects, voltage transitions). The power stage simply needs to respond to a voltage-set command, dramatically reducing firmware development effort and ensuring protocol compliance."
        },
        {
          title: "Switching Frequency 300-500 kHz",
          detail: "This frequency range, enabled by GaN, pushes the transformer to a fraction of the size needed at the traditional 65-100 kHz. The magnetics and filter capacitors are the largest components in any power supply, so shrinking them is the primary path to achieving the pocket-friendly 100cm\u00b3 target."
        },
        {
          title: "PFC Required Above 75W",
          detail: "Active power factor correction is mandatory for regulatory compliance at this power level and ensures the charger draws sinusoidal current from the mains. It also provides a stable ~400V DC bus that simplifies the main converter design and improves efficiency across the universal input voltage range."
        }
      ],
      tradeoffs: [
        {
          title: "GaN Cost vs. Size Reduction",
          detail: "GaN FETs cost 2-3x more than equivalent silicon MOSFETs, adding $2-4 to the BOM. However, the faster switching enables a 40-50% reduction in transformer and capacitor size, which not only saves space but also reduces the cost of those passive components, often resulting in a net system cost reduction."
        },
        {
          title: "Active-Clamp Flyback vs. LLC Resonant",
          detail: "The active-clamp flyback uses a single transformer and has a simpler control scheme, making it easier to design and debug. An LLC resonant converter achieves 1-2% higher efficiency at full load through zero-voltage switching, but requires a resonant tank (inductor + capacitor) and more complex frequency-modulated control."
        },
        {
          title: "Planar vs. Wound Transformer",
          detail: "Planar transformers using PCB trace windings are extremely flat and have highly repeatable performance since they are manufactured as part of the PCB process. However, they are more expensive than traditional wound transformers and have limited flexibility for design changes once the PCB is fabricated."
        },
        {
          title: "Higher Switching Frequency Trade-off",
          detail: "Pushing frequency above 500 kHz would further shrink components but increases switching losses (even in GaN), creates more challenging EMI that requires better filtering, and makes PCB layout more critical. The 300-500 kHz range represents the current practical sweet spot for GaN-based charger designs."
        },
        {
          title: "Primary-Side vs. Secondary-Side Regulation",
          detail: "Primary-side regulation eliminates the optocoupler, saving one component and improving transient response. However, it has worse load regulation (\u00b13-5% vs. \u00b11%) because it estimates the output voltage from primary-side waveforms rather than directly measuring it, which may not meet the tight USB PD voltage tolerance."
        }
      ]
    }
  },
  {
    id: "esd-8",
    domain: "electronics",
    difficulty: "medium",
    title: "Digital Audio Amplifier",
    description: "Design a Class-D audio amplifier for a portable Bluetooth speaker with DSP-based crossover and equalization.",
    constraints: [
      "Output power: 2 \u00d7 20W into 4\u03a9",
      "THD+N < 0.1% at 1W",
      "Battery powered (14.4V 4S Li-ion)",
      "Bluetooth 5.0 with aptX/AAC codec support",
      "DSP for crossover, EQ, limiter, and bass boost"
    ],
    hints: [
      "How do you minimize idle power consumption in Class-D?",
      "What sampling rate and bit depth for the DSP?",
      "How do you handle the LC output filter design?"
    ],
    referenceSolution: {
      summary: "Integrated Class-D amplifier IC with I2S input from a Bluetooth SoC, DSP running on the Bluetooth chip or a dedicated audio DSP for EQ/crossover, LC output filter into speakers. The all-digital audio path from Bluetooth reception through DSP processing to the Class-D amplifier's I2S input avoids analog noise pickup entirely. The Class-D topology achieves 85-90% efficiency, which is critical for battery life compared to the roughly 50% efficiency of a Class-AB design at the same power level.",
      diagram: [
        "\u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "\u2502              Digital Audio Amplifier                   \u2502",
        "\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        "  Phone/      \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  Laptop      \u2502  Bluetooth SoC (QCC5141)              \u2502",
        "    \u2502         \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u2502",
        "    \u2514\u2500\u2500\u2500BT\u2500\u2500\u2500\u25b6\u2502  \u2502  BT   \u2502\u2500\u25b6\u2502 Codec \u2502\u2500\u25b6\u2502  DSP  \u2502  \u2502",
        "   5.0/aptX   \u2502  \u2502 Radio \u2502  \u2502 Decode\u2502  \u2502  EQ/  \u2502  \u2502",
        "              \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2502aptX/ \u2502  \u2502 Xover\u2502  \u2502",
        "              \u2502              \u2502 AAC  \u2502  \u2502 Limit\u2502  \u2502",
        "              \u2502              \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2514\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2518  \u2502",
        "              \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "                                        \u2502 I2S Digital",
        "              \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "              \u2502  Class-D Amplifier (TAS5760M)           \u2502",
        "              \u2502  2 x 20W, I2S in, integrated drivers    \u2502",
        "              \u2514\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "                   \u2502 PWM L               \u2502 PWM R",
        "              \u250c\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510     \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "              \u2502 LC Filter L \u2502     \u2502 LC Filter R \u2502",
        "              \u2502 10\u00b5H+680nF \u2502     \u2502 10\u00b5H+680nF \u2502",
        "              \u2514\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518     \u2514\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "                   \u2502                   \u2502",
        "              \u250c\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2510    \u250c\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "              \u2502 Speaker L  \u2502    \u2502 Speaker R  \u2502",
        "              \u2502 4\u03a9         \u2502    \u2502 4\u03a9         \u2502",
        "              \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518    \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        " \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        " \u2502 4S Li-ion   \u2502  \u2502 Buck 3.3V   \u2502",
        " \u2502 14.4V + BMS \u2502\u2500\u25b6\u2502 for digital \u2502",
        " \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518"
      ].join("\n"),
      components: [
        {
          title: "Bluetooth SoC (Qualcomm QCC5141)",
          detail: "A Bluetooth 5.0 audio SoC with built-in support for aptX, AAC, and SBC codecs, plus an integrated DSP core for real-time audio processing. It handles Bluetooth reception, codec decoding, EQ, crossover filtering, and limiter functions all in one chip, outputting processed audio as a digital I2S stream."
        },
        {
          title: "Class-D Amplifier IC (TI TAS5760M)",
          detail: "A stereo 2x20W Class-D amplifier with a digital I2S input interface and integrated gate drivers. By accepting digital audio directly, it eliminates the DAC stage and analog signal path that would introduce noise. Its 85-90% efficiency means only 4-6W of heat at full power, versus 40W for a Class-AB equivalent."
        },
        {
          title: "LC Output Filter (per channel)",
          detail: "A second-order Butterworth filter using a 10\u00b5H inductor and 680nF capacitor per channel, with a cutoff frequency around 40 kHz. This filter reconstructs the analog audio signal from the amplifier's high-frequency PWM output while attenuating the switching frequency components to prevent EMI and speaker damage."
        },
        {
          title: "Battery Pack (4S 18650 Li-ion)",
          detail: "Four 18650 lithium-ion cells in series providing 14.4V nominal (16.8V fully charged, 12V depleted), with a battery management system for cell balancing, overcurrent, and overdischarge protection. The 4S configuration provides enough voltage headroom for 20W output into 4-ohm speakers at the amplifier's maximum efficiency point."
        },
        {
          title: "Buck Converter (3.3V for Digital)",
          detail: "A switching regulator that efficiently steps down the 14.4V battery voltage to 3.3V for the Bluetooth SoC and other digital circuits. A buck converter is used rather than an LDO because the large voltage drop (14.4V to 3.3V) would waste 77% of the digital supply power as heat in a linear regulator."
        },
        {
          title: "Speakers (Full-Range or 2-Way)",
          detail: "Either two full-range 4-ohm drivers for simplicity, or a woofer and tweeter pair per channel with a DSP-based crossover. The 2-way configuration with DSP crossover sounds significantly better due to optimized frequency handling by each driver, and the crossover is implemented in software rather than with bulky passive components."
        },
        {
          title: "Optional DAC (for Separate DSP)",
          detail: "If a dedicated audio DSP is used instead of the Bluetooth SoC's built-in DSP, a high-quality DAC may be needed between the DSP output and the amplifier input. However, since both the QCC5141 and TAS5760M support I2S, the entire signal path can remain digital, making the DAC unnecessary in this design."
        },
        {
          title: "Microphone (for Hands-Free)",
          detail: "An optional MEMS microphone enables hands-free calling and voice assistant integration. In a premium version, a feedback microphone could also enable basic active noise cancellation, though this significantly increases DSP processing requirements and firmware complexity."
        }
      ],
      keyDecisions: [
        {
          title: "Class-D over Class-AB",
          detail: "Class-D achieves 85-90% efficiency compared to roughly 50% for Class-AB at the same output power. For a battery-powered speaker delivering 2x20W, this means 4-6W of waste heat versus 40W, which directly translates to longer battery life and eliminates the need for a large heatsink."
        },
        {
          title: "All-Digital I2S Audio Path",
          detail: "The I2S digital connection from the Bluetooth SoC directly to the Class-D amplifier avoids any analog signal routing on the PCB. This eliminates the noise pickup, ground loops, and signal degradation that analog interconnects suffer from, especially in a compact enclosure near switching power supplies and motor drivers."
        },
        {
          title: "DSP Crossover in Software",
          detail: "Implementing the crossover filter in the DSP rather than with passive components (inductors and capacitors) saves board space, weight, and cost while allowing the crossover frequency and slope to be tuned in firmware. It also enables features like bass boost, loudness compensation, and room correction that are impossible with passive components."
        },
        {
          title: "LC Filter Cutoff at ~40 kHz",
          detail: "The output filter cutoff is set well above the 20 kHz audio band to avoid attenuating audible frequencies, while still providing sufficient attenuation of the Class-D switching frequency (typically 300-400 kHz). The 2nd-order Butterworth response provides a flat passband with no peaking near cutoff."
        },
        {
          title: "aptX for Low Latency",
          detail: "The aptX codec provides approximately 40ms end-to-end latency compared to 100-200ms for standard SBC. This low latency is critical for video synchronization when using the speaker as a TV or laptop audio output, where lip-sync errors become noticeable above 80ms."
        }
      ],
      tradeoffs: [
        {
          title: "Integrated vs. Discrete Amplifier",
          detail: "An integrated Class-D amplifier IC like the TAS5760M is far simpler to design with and has proven performance. A discrete Class-D design using individual MOSFETs and gate drivers offers more flexibility in gain, output power, and filter design, but requires significantly more engineering effort and board space."
        },
        {
          title: "DSP Crossover Latency",
          detail: "The DSP crossover adds approximately 1ms of latency to the audio path due to the FIR/IIR filter processing time. This is completely imperceptible for music playback but theoretically adds to the total Bluetooth latency chain. The benefit of eliminating passive crossover components far outweighs this negligible delay."
        },
        {
          title: "Higher Switching Frequency Trade-off",
          detail: "Increasing the Class-D switching frequency above 400 kHz allows a smaller LC output filter (smaller inductor, smaller capacitor). However, it increases switching losses in the output FETs and generates more EMI that may require additional shielding, so 300-400 kHz is the common compromise."
        },
        {
          title: "4S vs. 3S Battery Configuration",
          detail: "A 4S (14.4V) configuration provides more voltage headroom for the amplifier to deliver 20W into 4-ohm loads, especially as the battery discharges. A 3S (10.8V) configuration would be simpler (fewer cells, simpler BMS) but limits maximum output power at low battery states and reduces the amplifier's efficiency."
        },
        {
          title: "Full-Range vs. 2-Way Speaker System",
          detail: "A single full-range driver per channel is simpler, cheaper, and lighter, but cannot match the audio quality of a dedicated woofer and tweeter pair. The DSP crossover makes a 2-way system much more practical than it would be with passive components, since the crossover frequency and slopes can be precisely tuned per driver."
        }
      ]
    }
  },
  {
    id: "esd-9",
    domain: "electronics",
    difficulty: "hard",
    title: "EEG Brain-Computer Interface",
    description: "Design a wearable EEG acquisition system that captures brain signals with enough resolution for basic BCI applications (motor imagery, P300).",
    constraints: [
      "8 channels, 24-bit resolution",
      "Sample rate: 250 Hz minimum per channel",
      "Input-referred noise < 1 \u00b5Vrms",
      "Wireless data transmission (BLE)",
      "Comfortable wearable form factor, 8+ hour battery"
    ],
    hints: [
      "What kind of front-end amplifier achieves sub-\u00b5V noise?",
      "How do you reject 50/60 Hz mains interference?",
      "What electrode type balances signal quality vs. comfort?"
    ],
    referenceSolution: {
      summary: "ADS1299 analog front-end (purpose-built for EEG) with dry electrodes, BLE-capable MCU, and on-board impedance checking. Data streamed to a host for processing. The ADS1299 integrates eight 24-bit delta-sigma ADCs with programmable gain amplifiers in a single chip, providing the sub-microvolt noise floor required to resolve EEG signals that typically range from 10-100 \u00b5V. The driven right leg circuit actively cancels common-mode interference, achieving over 80 dB CMRR to reject 50/60 Hz mains pickup.",
      diagram: [
        "\u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "\u2502            EEG Brain-Computer Interface                \u2502",
        "\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502       Wearable Headband / Cap                       \u2502",
        "  \u2502                                                      \u2502",
        "  \u2502  E1  E2  E3  E4  E5  E6  E7  E8    REF   DRL     \u2502",
        "  \u2502  \u2502   \u2502   \u2502   \u2502   \u2502   \u2502   \u2502   \u2502     \u2502     \u2502      \u2502",
        "  \u2502  (dry gold-plated spring-loaded electrodes)         \u2502",
        "  \u2514\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "     \u2502   \u2502   \u2502   \u2502   \u2502   \u2502   \u2502   \u2502       \u2502     \u2502",
        "  \u250c\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502           ADS1299 Analog Front-End                  \u2502",
        "  \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u2502",
        "  \u2502  \u2502 8x PGA (gain 1-24) \u2500\u25b6 8x 24-bit \u0394\u03a3 ADC \u2502  \u2502",
        "  \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2502",
        "  \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510              \u2502",
        "  \u2502  \u2502 Bias Drive\u2502  \u2502 Impedance  \u2502              \u2502",
        "  \u2502  \u2502 (DRL)     \u2502  \u2502 Check      \u2502              \u2502",
        "  \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518              \u2502",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "                    \u2502 SPI (24-bit x 8ch @ 250Hz)",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502         MCU (nRF52840)                        \u2502",
        "  \u2502  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510    \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u2502",
        "  \u2502  \u2502 SPI Master \u2502    \u2502 BLE 5.0 Radio    \u2502  \u2502",
        "  \u2502  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518    \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2502",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "                            \u2502 BLE 5.0",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u252c\u2500\u252c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502 LiPo      \u2502  \u2502 Host  \u2502 \u2502 BCI Software  \u2502",
        "  \u2502 500mAh    \u2502  \u2502 PC /  \u2502 \u2502 FFT, Feature  \u2502",
        "  \u2502 (~10 hrs) \u2502  \u2502 Phone \u2502 \u2502 Extraction,   \u2502",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518  \u2502       \u2502 \u2502 Classification\u2502",
        "                  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2534\u2500\u2534\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518",
        "",
        "  \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510",
        "  \u2502 Ultra-low-noise LDO (<10\u00b5Vrms) for analog     \u2502",
        "  \u2502 Separate digital LDO for MCU                   \u2502",
        "  \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518"
      ].join("\n"),
      components: [
        {
          title: "Analog Front-End (ADS1299)",
          detail: "A purpose-built 8-channel biopotential analog front-end with 24-bit delta-sigma ADCs, integrated programmable gain amplifiers (gain 1-24x), and built-in bias drive and lead-off detection circuits. This single IC replaces what would otherwise require dozens of discrete op-amps, instrumentation amplifiers, and ADCs, while achieving input-referred noise below 1 \u00b5Vrms."
        },
        {
          title: "Dry Electrodes (Gold-Plated Spring-Loaded Pins)",
          detail: "Gold-plated spring-loaded pin electrodes that make contact with the scalp without requiring conductive gel. They sacrifice some signal quality (5-10x higher electrode-skin impedance than wet electrodes) in exchange for dramatically improved user comfort and ease of application, which is essential for a consumer wearable device."
        },
        {
          title: "Reference/Bias Electrodes (Driven Right Leg)",
          detail: "The driven right leg (DRL) circuit inverts the common-mode signal picked up by all channels and feeds it back to the body through a dedicated electrode. This active cancellation achieves over 80 dB of common-mode rejection ratio, effectively suppressing 50/60 Hz mains interference that would otherwise overwhelm the microvolt-level EEG signals."
        },
        {
          title: "MCU (nRF52840)",
          detail: "A BLE 5.0-capable ARM Cortex-M4F microcontroller that reads data from the ADS1299 via SPI and streams it wirelessly to the host device. Its floating-point unit can perform basic signal conditioning (filtering, artifact detection) on-board, and the BLE 5.0 radio provides sufficient bandwidth for the 48 kbps data stream with low power consumption."
        },
        {
          title: "Power Supply (Ultra-Low-Noise LDO)",
          detail: "An analog LDO regulator with output noise below 10 \u00b5Vrms provides the clean supply rail for the ADS1299 and electrodes. A separate digital LDO powers the MCU and BLE radio. This split-supply approach prevents digital switching noise from coupling into the extremely sensitive analog measurement circuits."
        },
        {
          title: "Battery (500mAh LiPo)",
          detail: "A small lithium-polymer cell providing approximately 10 hours of continuous 8-channel streaming, comfortably exceeding the 8-hour requirement. The battery is chosen to balance runtime against the weight and size constraints of a head-worn device, where every gram affects user comfort."
        },
        {
          title: "Impedance Check Circuit",
          detail: "A circuit that injects a small known AC current through each electrode and measures the resulting voltage to determine electrode-skin impedance. This is critical for ensuring good signal quality before and during recording, and can alert the user if an electrode has lost contact or needs repositioning."
        },
        {
          title: "Headband/Cap (Flexible 3D-Printed Frame)",
          detail: "A lightweight, adjustable headband or cap that positions the electrodes at standard 10-20 system locations on the scalp. The frame must accommodate different head sizes while maintaining consistent electrode pressure, and the electronics module should be removable for charging and cleaning."
        }
      ],
      keyDecisions: [
        {
          title: "ADS1299 as Integrated Solution",
          detail: "The ADS1299 was specifically designed for EEG and ECG applications, integrating PGA, ADC, bias drive, and lead-off detection in a single chip. While expensive at roughly $30, it replaces what would otherwise be a complex discrete design with dozens of components, and its sub-\u00b5V noise floor is validated by thousands of published research studies using this exact IC."
        },
        {
          title: "24-Bit ADC for Dynamic Range",
          detail: "The 24-bit delta-sigma ADC provides approximately 120 dB of dynamic range, allowing it to simultaneously capture microvolt-level EEG signals and millivolt-level artifacts (eye blinks, muscle movement) without clipping. This wide dynamic range means artifacts can be removed in post-processing rather than lost to ADC saturation."
        },
        {
          title: "Dry Electrodes for Consumer Usability",
          detail: "Wet gel electrodes provide the best signal quality but require preparation time, create a mess, and dry out during long sessions. Dry electrodes sacrifice some signal quality (higher impedance, more motion artifacts) but enable a put-on-and-go user experience that is essential for consumer BCI adoption outside of clinical settings."
        },
        {
          title: "DRL for Common-Mode Rejection",
          detail: "The driven right leg circuit actively cancels the 50/60 Hz mains interference that is the dominant noise source in EEG recordings. This achieves over 80 dB CMRR without requiring heavy analog notch filters that could distort the EEG signal, particularly in frequency bands of interest like alpha (8-13 Hz) and beta (13-30 Hz)."
        },
        {
          title: "BLE Streaming Bandwidth",
          detail: "At 250 Hz sample rate across 8 channels at 24 bits, the raw data rate is approximately 48 kbps. BLE 5.0 comfortably handles this throughput with room to spare for protocol overhead and impedance check data. The wireless link adds roughly 20ms of latency, which is acceptable for BCI applications where response times of 100-500ms are typical."
        }
      ],
      tradeoffs: [
        {
          title: "Dry vs. Wet Electrodes",
          detail: "Dry electrodes have 5-10x higher electrode-skin impedance (5-50 k\u03a9 vs. 1-5 k\u03a9 for wet), which increases noise and susceptibility to motion artifacts. However, they enable immediate use without gel preparation, are more comfortable for long sessions, and do not degrade over time as gel dries out. For consumer BCI, the usability advantage typically outweighs the signal quality loss."
        },
        {
          title: "ADS1299 Cost vs. Discrete Design",
          detail: "The ADS1299 costs roughly $30, which is expensive for a single IC. However, building equivalent performance from discrete instrumentation amplifiers, ADCs, and multiplexers would cost more in total BOM, require far more board space, and demand extensive analog design expertise. The integrated solution also has a smaller footprint critical for a wearable form factor."
        },
        {
          title: "8 Channels vs. Higher Density",
          detail: "Eight channels provide sufficient spatial resolution for basic BCI paradigms like motor imagery (left/right hand) and P300 speller interfaces. However, more advanced applications like source localization or complex gesture decoding require 32-64 channels, which would need multiple ADS1299 chips (they can be daisy-chained) and a much more complex headset with more electrodes."
        },
        {
          title: "BLE Latency vs. Convenience",
          detail: "BLE adds approximately 20ms of latency to the data stream, which is acceptable for most BCI applications where the classification pipeline itself takes 100-500ms. A wired USB connection would eliminate this latency entirely but tethers the user to a computer, defeating the purpose of a wearable device. For real-time neurofeedback applications requiring minimal delay, wired operation may still be preferred."
        },
        {
          title: "On-Board vs. Host-Side Processing",
          detail: "Performing FFT, feature extraction, and classification on-board the nRF52840 would reduce BLE bandwidth requirements and enable standalone operation. However, the Cortex-M4F has limited processing power for real-time signal processing across 8 channels, and running complex classifiers would significantly increase power consumption. Offloading to a powerful host computer is the practical choice for current BCI applications."
        }
      ]
    }
  },

  // ===================== GENERAL ENGINEERING DESIGN =====================
  {
    id: "ged-1",
    domain: "engineering",
    difficulty: "easy",
    title: "Automated Plant Watering System",
    description: "Design a system that automatically waters indoor plants based on soil moisture levels, with scheduling and remote monitoring.",
    constraints: [
      "Support up to 8 plants with different watering needs",
      "Soil moisture sensing per plant",
      "Water reservoir with level sensing",
      "WiFi-connected for remote monitoring",
      "Battery backup for power outages"
    ],
    hints: [
      "How do you handle different plant water requirements?",
      "What happens when the reservoir is empty?",
      "How do you prevent overwatering?"
    ],
    referenceSolution: {
      diagram: [
        "+---------------------------------------------------------+",
        "|                  PLANT WATERING SYSTEM                   |",
        "+---------------------------------------------------------+",
        "|                                                         |",
        "|  +----------+    SPI/I2C    +--------+    WiFi          |",
        "|  | Moisture  |------------->|  ESP32 |---------> Cloud  |",
        "|  | Sensors   |  (x8 ADC)   |  MCU   |   Dashboard/App  |",
        "|  | (x8)      |             +---+----+                   |",
        "|  +----------+                  |                        |",
        "|                          GPIO  |  Relay                 |",
        "|                          Pins  |  Module                |",
        "|  +----------+             +----v-----+                  |",
        "|  | Ultrasonic|             | Solenoid  |                |",
        "|  | Level     |             | Valves x8 |                |",
        "|  | Sensor    |             +----+------+                |",
        "|  +-----+----+                  |                        |",
        "|        |                       v                        |",
        "|  +-----v----+           +------+-------+                |",
        "|  | Water     |  Gravity | Drip Tubing  |                |",
        "|  | Reservoir |--------->| to 8 Plants  |                |",
        "|  | (5-10L)   |  Feed   +-------+------+                |",
        "|  +-----------+                                          |",
        "|                                                         |",
        "|  +------------------+                                   |",
        "|  | 12V PSU + UPS    |---> Powers all components         |",
        "|  | (Battery Backup) |                                   |",
        "|  +------------------+                                   |",
        "+---------------------------------------------------------+"
      ].join("\n"),
      summary: "Microcontroller-based system with per-plant moisture sensors and solenoid valves, gravity-fed from a reservoir, with WiFi for monitoring dashboard. The ESP32 polls each capacitive sensor on a configurable interval, compares against per-plant thresholds, and opens the corresponding solenoid for a time-limited watering cycle. An ultrasonic sensor monitors reservoir level and triggers push notifications before the tank runs dry.",
      components: [
        {
          title: "MCU with WiFi (ESP32)",
          detail: "Controls valves, reads sensors, and serves a web dashboard. The ESP32 is chosen for its built-in WiFi, multiple ADC channels for reading all 8 moisture sensors, and deep-sleep capability for power efficiency during idle periods."
        },
        {
          title: "Capacitive Soil Moisture Sensors x8",
          detail: "Each sensor provides an analog output proportional to soil moisture. Capacitive types are chosen over resistive because they have no exposed metal electrodes, which eliminates galvanic corrosion in perpetually damp soil and extends sensor life from weeks to years."
        },
        {
          title: "Solenoid Valves x8",
          detail: "12V normally-closed valves, one per plant drip line. Normally-closed ensures that a power failure does not result in uncontrolled watering, which would flood the plants. Each valve is independently controlled through the relay module."
        },
        {
          title: "Water Reservoir (5-10L)",
          detail: "Elevated above the plant line to enable gravity-fed water delivery without requiring a pump. The size supports approximately one week of watering for 8 medium plants, reducing refill frequency."
        },
        {
          title: "Ultrasonic Level Sensor (HC-SR04)",
          detail: "Mounted at the top of the reservoir, it measures distance to the water surface to compute remaining volume. This non-contact approach avoids corrosion issues and works reliably with any water type."
        },
        {
          title: "12V Pump (backup)",
          detail: "A small submersible or diaphragm pump provides water pressure if the gravity feed is insufficient due to reservoir placement constraints. It activates only when valve flow rate drops below the expected threshold."
        },
        {
          title: "Relay Module",
          detail: "An 8-channel relay board switches the 12V solenoid valves and pump from the ESP32 3.3V GPIO signals. Optical isolation on the relay board protects the MCU from back-EMF spikes generated when solenoid coils de-energize."
        },
        {
          title: "12V Power Supply + UPS Module",
          detail: "A mains-powered 12V supply with a battery backup charging circuit ensures the system continues operating during power outages. The UPS module switches to battery seamlessly, preventing plants from missing scheduled watering cycles."
        },
        {
          title: "Drip Irrigation Tubing",
          detail: "Standard 4mm drip tubing delivers water directly to each pot with minimal waste. Drip emitters at each plant provide a controlled, slow flow that prevents soil erosion and ensures even water distribution."
        }
      ],
      keyDecisions: [
        {
          title: "Capacitive over resistive sensors",
          detail: "Capacitive sensors last significantly longer than resistive ones because they have no exposed metal corroding in wet soil. While they cost slightly more per unit, the multi-year lifespan avoids frequent replacements and recalibration."
        },
        {
          title: "Per-plant configurable thresholds",
          detail: "Each plant species has different moisture needs: a succulent thrives at 20% moisture while a fern requires 60%. Configurable thresholds stored in the ESP32 flash allow the owner to tune each channel independently via the web dashboard."
        },
        {
          title: "Time-limited watering cycles",
          detail: "Each valve open event is capped at 30 seconds as a safety measure against a valve stuck in the open position. This prevents a single malfunction from draining the entire reservoir and flooding a plant."
        },
        {
          title: "Low reservoir push notification",
          detail: "The system sends a WiFi push notification when the reservoir drops below 20% capacity. This early warning gives the owner time to refill before the tank runs completely dry and plants miss a watering cycle."
        },
        {
          title: "Moisture history data logging",
          detail: "Logging moisture readings over time helps the owner tune thresholds by observing how quickly each plant dries out. This data-driven approach replaces guesswork and leads to healthier plants with less water waste."
        }
      ],
      tradeoffs: [
        {
          title: "Gravity feed vs. pump-driven",
          detail: "Gravity feed is simpler and works during power outages since it requires no electricity, but it constrains reservoir placement to above the plants. A pump-driven system offers flexible placement but adds a failure point and power dependency."
        },
        {
          title: "Solenoid valves vs. peristaltic pumps",
          detail: "Solenoid valves are reliable and fast-acting but require 12V and can be noisy. Peristaltic pumps offer gentler flow and precise volume control but are slower to deliver the same amount of water and cost more per channel."
        },
        {
          title: "WiFi vs. Bluetooth connectivity",
          detail: "WiFi is more convenient for remote monitoring from anywhere but draws more power than Bluetooth. Since this system is mains-powered with battery backup, the higher WiFi power draw is acceptable in exchange for the ability to check plant status remotely."
        },
        {
          title: "Per-plant valves vs. shared distribution",
          detail: "Individual valves for each plant add cost and wiring complexity but prevent cross-contamination of watering schedules. A shared manifold would be cheaper but forces all plants onto the same watering cycle, which is unsuitable for mixed species."
        }
      ]
    }
  },
  {
    id: "ged-2",
    domain: "engineering",
    difficulty: "easy",
    title: "Portable Weather Station",
    description: "Design a portable, self-contained weather station for outdoor events or camping that displays current conditions and short-term trends.",
    constraints: [
      "Measures: temperature, humidity, pressure, wind speed, rainfall",
      "Battery powered (solar-assisted), lasts a weekend without sun",
      "LCD/e-ink display readable in sunlight",
      "Data logging to SD card",
      "Deployable in < 5 minutes, lightweight (< 2kg)"
    ],
    hints: [
      "How do you make the wind sensor compact and portable?",
      "How do you derive weather trends from barometric pressure?",
      "What display technology works best in direct sunlight?"
    ],
    referenceSolution: {
      diagram: [
        "+-----------------------------------------------------------+",
        "|              PORTABLE WEATHER STATION                      |",
        "+-----------------------------------------------------------+",
        "|                                                           |",
        "|  +------------------+                                     |",
        "|  | Telescoping Mast |  (folds to 30cm, extends to 1m)    |",
        "|  +--------+---------+                                     |",
        "|           |                                               |",
        "|   +-------+-------+                                       |",
        "|   | Folding Cup    |  Hall Effect                         |",
        "|   | Anemometer     +----+                                 |",
        "|   +---------------+     |                                 |",
        "|                         v                                 |",
        "|   +---------------+   +-----------+   +-------------+    |",
        "|   | Tipping Bucket |  |  ESP32 /   |   | E-Ink 4.2\\\" |    |",
        "|   | Rain Gauge     +->| STM32 MCU  +-->| Display     |    |",
        "|   | (collapsible)  |  |            |   | (sunlight   |    |",
        "|   +---------------+   +--+--+--+--+   |  readable)  |    |",
        "|                          |  |  |      +-------------+    |",
        "|   +---------------+      |  |  |                         |",
        "|   | BME280        +------+  |  +-----> SD Card (CSV)     |",
        "|   | Temp/Hum/Pres |         |                            |",
        "|   +---------------+         v                            |",
        "|                     +-------+--------+                   |",
        "|                     | LiPo 6000mAh   |                  |",
        "|                     | + 1W Solar Panel|                  |",
        "|                     +----------------+                   |",
        "+-----------------------------------------------------------+"
      ].join("\n"),
      summary: "Modular sensor mast with folding anemometer, e-ink display base unit, and solar-trickle-charged battery pack. All data is logged to SD card in CSV format with trend graphs displayed on the e-ink screen. The entire assembly packs flat for transport and deploys in under 5 minutes by extending the telescoping mast and unfolding the rain gauge funnel.",
      components: [
        {
          title: "MCU (ESP32 or STM32)",
          detail: "Handles sensor reading, display driving, and data logging. The ESP32 is preferred if BLE phone connectivity is desired; the STM32L4 is preferred for ultra-low power operation. Both have sufficient ADC channels and SPI/I2C buses for all peripherals."
        },
        {
          title: "BME280 Sensor",
          detail: "A single chip measures temperature, humidity, and barometric pressure, reducing board space and power draw. Its I2C interface keeps wiring simple, and its factory calibration provides good accuracy without per-unit tuning."
        },
        {
          title: "Folding Cup Anemometer",
          detail: "A small three-cup anemometer with a hall effect sensor counts rotations to calculate wind speed. The folding design collapses the cups flat against the shaft for packing, making it practical for a portable kit."
        },
        {
          title: "Tipping Bucket Rain Gauge",
          detail: "A proven mechanical design where each 0.2mm of rainfall tips a small bucket, triggering a reed switch pulse. The collapsible funnel folds flat for transport while providing adequate collection area when deployed."
        },
        {
          title: "E-Ink Display (4.2 inch)",
          detail: "An e-ink display is perfectly readable in direct sunlight, unlike LCDs which wash out. It draws zero power to maintain its image, consuming energy only during refresh cycles, which dramatically extends battery life."
        },
        {
          title: "SD Card Module",
          detail: "Logs timestamped readings in CSV format for easy import into spreadsheets or analysis tools. The universal file format ensures compatibility with any computer without proprietary software."
        },
        {
          title: "LiPo Battery (6000mAh)",
          detail: "Provides 48+ hours of operation without any solar input, easily covering a full weekend event. The single-cell LiPo is lightweight at approximately 110 grams and provides a stable 3.7V nominal voltage."
        },
        {
          title: "Small Solar Panel (1W)",
          detail: "A compact panel trickle-charges the battery during daylight hours, extending runtime significantly in summer. Even partial sun can offset the system draw of approximately 50mW, making multi-week deployment feasible."
        },
        {
          title: "Telescoping Mast",
          detail: "Lightweight aluminum mast that folds to 30cm for transport and extends to approximately 1m for deployment. Elevating the anemometer above ground level gives more accurate wind readings by reducing surface turbulence effects."
        }
      ],
      keyDecisions: [
        {
          title: "E-ink over LCD display",
          detail: "E-ink was chosen because it requires zero power to maintain an image and is perfectly visible in direct sunlight. The slow refresh rate of 1-2 seconds is acceptable since weather data only needs updating every 30 seconds."
        },
        {
          title: "Pressure trend as arrow indicators",
          detail: "Barometric pressure change over a 3-hour window is displayed as simple rising, falling, or steady arrow indicators. This gives a useful short-term weather forecast without requiring complex algorithms or internet connectivity."
        },
        {
          title: "Sample vs. display rate separation",
          detail: "All sensors are sampled every 10 seconds to capture gusts and rapid changes, but the display only updates every 30 seconds. This saves significant power on e-ink refreshes while still logging high-resolution data to the SD card."
        },
        {
          title: "CSV data format",
          detail: "Data is logged in plain CSV rather than a proprietary binary format. While CSV uses more storage space, SD cards are cheap and the universal format means any spreadsheet or analysis tool can open the files directly."
        },
        {
          title: "Folding and collapsible component design",
          detail: "The mast, rain gauge funnel, and anemometer all pack flat for portability. This modular approach keeps the total packed size under the 2kg weight limit while still providing full weather station functionality when deployed."
        }
      ],
      tradeoffs: [
        {
          title: "E-ink refresh speed vs. power savings",
          detail: "E-ink takes 1-2 seconds to refresh, which prevents real-time animation of wind gusts. However, the massive power savings compared to an always-on LCD extend battery life from hours to days, which is the higher priority for a portable device."
        },
        {
          title: "Cup anemometer vs. ultrasonic",
          detail: "A cup anemometer is robust and inexpensive but less accurate than ultrasonic types at low wind speeds below 1 m/s. Ultrasonic anemometers have no moving parts but cost 10-20x more and draw significantly more power."
        },
        {
          title: "Tipping bucket simplicity vs. light rain accuracy",
          detail: "The tipping bucket rain gauge is simple and reliable but misses very light drizzle below its 0.2mm resolution. A weighing gauge would capture finer precipitation but adds weight, cost, and calibration complexity."
        },
        {
          title: "Solar panel weight vs. extended runtime",
          detail: "The 1W solar panel adds approximately 100g of weight but significantly extends runtime in summer conditions. For a strict weight budget, it could be omitted if weekend-only operation is sufficient."
        },
        {
          title: "SD card logging vs. wireless data access",
          detail: "SD card logging means no remote access to data during deployment. Adding a BLE module would enable phone connectivity for live monitoring, but increases power draw and adds another component to the limited weight budget."
        }
      ]
    }
  },
  {
    id: "ged-3",
    domain: "engineering",
    difficulty: "medium",
    title: "Home Energy Monitoring System",
    description: "Design a system to monitor and analyze whole-home electricity consumption in real-time, with per-circuit breakdown and cost tracking.",
    constraints: [
      "Non-invasive installation (clamp-on current sensors)",
      "Monitor up to 16 circuits in the breaker panel",
      "Real-time display with < 2 second updates",
      "Historical data storage for 1+ year",
      "Cost calculation using time-of-use electricity rates"
    ],
    hints: [
      "How do you measure real power vs. apparent power?",
      "How do you handle different circuit breaker ratings?",
      "What sampling rate do you need for accurate power measurement?"
    ],
    referenceSolution: {
      diagram: [
        "+---------------------------------------------------------------+",
        "|             HOME ENERGY MONITORING SYSTEM                      |",
        "+---------------------------------------------------------------+",
        "|                                                               |",
        "|  BREAKER PANEL                                                |",
        "|  +----------------------------+                               |",
        "|  | Circuit 1  ---[CT]---+     |                               |",
        "|  | Circuit 2  ---[CT]---+     |                               |",
        "|  | Circuit 3  ---[CT]---+     |     +------------------+     |",
        "|  |    ...               +---->|---->| Analog Front-End |     |",
        "|  | Circuit 16 ---[CT]---+     |     | (Burden R, Bias, |     |",
        "|  |                      |     |     |  Anti-alias LPF) |     |",
        "|  | Mains ---[AC-AC Xfmr]+--->|     +--------+---------+     |",
        "|  +----------------------------+              |               |",
        "|                                         SPI  |               |",
        "|                                    +---------v----------+    |",
        "|                                    | Metering IC        |    |",
        "|                                    | (ATM90E32/ADE7880) |    |",
        "|                                    | V x I, PF, THD    |    |",
        "|                                    +---------+----------+    |",
        "|                                         SPI  |               |",
        "|                                    +---------v----------+    |",
        "|                                    |     ESP32 MCU      |    |",
        "|                                    |  +------+-------+  |    |",
        "|                                    |  | Web Dashboard |  |    |",
        "|                                    |  | (Real-time)   |  |    |",
        "|                                    |  +--------------+  |    |",
        "|                                    |  | SD / Flash    |  |    |",
        "|                                    |  | (1yr history) |  |    |",
        "|                                    |  +--------------+  |    |",
        "|                                    +--------------------+    |",
        "|                                                               |",
        "|  +-------------------+                                        |",
        "|  | DIN-Rail Enclosure|  Mounts inside/near breaker panel      |",
        "|  +-------------------+                                        |",
        "+---------------------------------------------------------------+"
      ].join("\n"),
      summary: "Current transformers (CTs) on each circuit feed an analog front-end, sampled by a dedicated metering IC computing real and reactive power, with a WiFi gateway pushing data to a local dashboard and database. The metering IC performs voltage-times-current multiplication in hardware at kilohertz rates, yielding true power factor and harmonic distortion measurements. Historical data is stored at progressively lower resolutions to fit a full year on local storage.",
      components: [
        {
          title: "Split-Core CTs x16 (e.g., SCT-013)",
          detail: "100A:50mA split-core current transformers clamp around each circuit wire without disconnecting anything. The split-core design is essential for non-invasive installation since the wire does not need to be threaded through a solid core."
        },
        {
          title: "Analog Front-End",
          detail: "Burden resistors convert CT current output to a voltage signal, bias networks center the AC waveform within the ADC input range, and anti-aliasing filters prevent high-frequency noise from corrupting measurements. This signal conditioning stage is critical for accurate readings from the metering IC."
        },
        {
          title: "Metering MCU (ATM90E32 or ADE7880)",
          detail: "A dedicated energy metering IC that performs voltage-times-current multiplication in hardware, computing real power, reactive power, power factor, and THD. Using a dedicated IC is far more accurate than attempting to sample and multiply waveforms in a general-purpose MCU ADC."
        },
        {
          title: "Main MCU (ESP32)",
          detail: "Reads metering IC registers via SPI, serves the web dashboard over WiFi, and manages data storage. The ESP32 provides sufficient processing power for the dashboard while keeping costs low and offering built-in WiFi."
        },
        {
          title: "Voltage Reference (AC-AC Adapter)",
          detail: "A small AC-AC adapter plugged into a nearby outlet provides the voltage waveform reference needed to compute true power. Without this, the system can only measure current and must assume voltage, making power factor invisible."
        },
        {
          title: "Local Storage (SD card or onboard flash)",
          detail: "Stores one year of per-circuit data using progressive resolution reduction: 1-second for the last 24 hours, 1-minute for the last month, and 15-minute averages for the full year. This tiered approach keeps storage requirements under 4GB."
        },
        {
          title: "Web Dashboard",
          detail: "A locally-hosted web interface displays real-time power draw per circuit, historical trends, cost calculations, and anomaly alerts. Running locally means no cloud dependency and no ongoing subscription fees."
        },
        {
          title: "DIN-Rail Enclosure",
          detail: "A standard DIN-rail mounted enclosure fits inside or directly adjacent to the breaker panel. This keeps all CT wiring short, reduces noise pickup, and provides a professional, safe installation."
        }
      ],
      keyDecisions: [
        {
          title: "Dedicated metering IC over software ADC sampling",
          detail: "The ATM90E32 handles voltage-times-current multiplication in hardware at precise timing, which is far more accurate than trying to sample two waveforms with a general-purpose ADC and multiply in software. The metering IC also provides power factor and harmonic analysis at no extra computational cost."
        },
        {
          title: "AC-AC voltage adapter for true power",
          detail: "A voltage reference via an AC-AC adapter provides the actual voltage waveform, enabling true power (watts) measurement rather than just apparent power (VA). This distinction matters for circuits with motors or power supplies that have significant reactive components."
        },
        {
          title: "2-4 kHz sampling rate per channel",
          detail: "Sampling at 2-4 kHz captures up to the 20th harmonic of the 50/60Hz mains frequency, enabling total harmonic distortion measurement. This is important because modern LED lights and switching power supplies draw highly non-sinusoidal currents."
        },
        {
          title: "Tiered data resolution for storage efficiency",
          detail: "Data stored at 1-second resolution for last 24 hours, 1-minute for last month, and 15-minute for the full year. This progressive downsampling keeps the total storage under 4GB while preserving high resolution for recent debugging and long-term trend analysis."
        },
        {
          title: "Configurable time-of-use rate schedules",
          detail: "Different electricity rate tiers (peak, off-peak, shoulder) are configurable in the dashboard, enabling accurate cost tracking. This feature helps users shift high-consumption activities to off-peak hours for real savings."
        }
      ],
      tradeoffs: [
        {
          title: "Dedicated metering IC cost vs. accuracy",
          detail: "A dedicated metering IC costs $5-8 per chip compared to using the free ADC in the MCU, but delivers dramatically better accuracy for power measurement. For a system designed to help users save money on electricity, the investment in measurement accuracy pays for itself quickly."
        },
        {
          title: "AC-AC adapter convenience vs. measurement quality",
          detail: "The AC-AC voltage adapter requires an additional power outlet near the breaker panel, which may not always be available. However, without it, the system can only estimate power by assuming nominal voltage, which can be off by 5-10% and completely misses power factor."
        },
        {
          title: "16 CTs vs. fewer main-feed-only monitoring",
          detail: "Installing 16 CTs means significant wiring work inside the breaker panel, which may require an electrician. Monitoring only the main feeds with 2-4 CTs is much simpler but loses the per-circuit breakdown that helps identify which appliances are the biggest consumers."
        },
        {
          title: "Local storage vs. cloud storage",
          detail: "Local storage is private and works offline with no subscription fees, but limits access to the local network. Cloud storage would enable mobile access from anywhere but introduces privacy concerns, ongoing costs, and a dependency on internet connectivity."
        },
        {
          title: "Higher sampling rate vs. processing overhead",
          detail: "Higher sampling rates improve accuracy on non-linear loads like LEDs and switching power supplies, but require more processing power and generate more data to store. The dedicated metering IC handles this in hardware, but adding more CT channels eventually requires multiple metering ICs."
        }
      ]
    }
  },
  {
    id: "ged-4",
    domain: "engineering",
    difficulty: "medium",
    title: "Automated Greenhouse Controller",
    description: "Design an integrated control system for a small greenhouse that manages climate, irrigation, and lighting to optimize plant growth.",
    constraints: [
      "Control: heating, cooling (fans/vents), grow lights, irrigation",
      "Sensors: temp, humidity, soil moisture, light level, CO2",
      "Multiple growing zones (at least 3) with independent control",
      "Programmable growth schedules (photoperiod, temp cycles)",
      "Weather integration \u2014 adjust for forecast"
    ],
    hints: [
      "How do you handle conflicting control signals (heating vs. ventilation)?",
      "What control algorithm balances responsiveness vs. stability?",
      "How do you handle sensor failure gracefully?"
    ],
    referenceSolution: {
      diagram: [
        "+-------------------------------------------------------------------+",
        "|              AUTOMATED GREENHOUSE CONTROLLER                       |",
        "+-------------------------------------------------------------------+",
        "|                                                                   |",
        "|  +---------------------+     MQTT/WiFi      +-----------------+  |",
        "|  | Central Controller  |<==================>| Weather API     |  |",
        "|  | (Raspberry Pi)      |                    | (Forecast Data) |  |",
        "|  | - PID Control Logic |                    +-----------------+  |",
        "|  | - Web UI Dashboard  |                                         |",
        "|  | - Growth Profiles   |                                         |",
        "|  +---+------+------+--+                                          |",
        "|      |      |      |        MQTT over WiFi                       |",
        "|      v      v      v                                             |",
        "|  +------+ +------+ +------+                                      |",
        "|  |Zone 1| |Zone 2| |Zone 3|   Each zone node (ESP32):           |",
        "|  |Node  | |Node  | |Node  |                                      |",
        "|  +--+---+ +--+---+ +--+---+   Sensors:                          |",
        "|     |        |        |        - DHT22 (temp/humidity)           |",
        "|     v        v        v        - Capacitive soil moisture        |",
        "|  [Actuators per zone]          - BH1750 (light level)           |",
        "|  - Relay -> Heater             - MH-Z19 (CO2)                   |",
        "|  - Motor -> Roof Vent                                            |",
        "|  - Relay -> Exhaust Fan        Actuators:                        |",
        "|  - Relay -> Grow Lights        - Heater, Vent, Fan              |",
        "|  - Valve -> Irrigation         - Grow Lights, Solenoid Valve    |",
        "|                                                                   |",
        "|  +-------------------+                                            |",
        "|  | Passive Backup:   |  Wax actuators open vents if power fails  |",
        "|  | Wax Vent Actuators|  (thermal expansion, no electronics)       |",
        "|  +-------------------+                                            |",
        "+-------------------------------------------------------------------+"
      ].join("\n"),
      summary: "Multi-zone PID-based climate control system with a central controller coordinating zone nodes, programmable growth profiles, and weather-reactive scheduling. Each of the three zones operates an independent ESP32 node that reads local sensors and drives actuators, while a Raspberry Pi central controller runs the PID loops, serves a web dashboard, and pulls weather forecast data to proactively adjust schedules. Passive wax vent actuators provide a fail-safe backup that opens vents if temperatures rise during a power outage.",
      components: [
        {
          title: "Central Controller (Raspberry Pi)",
          detail: "Runs the PID control logic for all zones, serves the web configuration UI, and integrates with weather forecast APIs. The Pi was chosen over a microcontroller because the control logic, web server, MQTT broker, and data logging benefit from a full Linux environment with abundant RAM and storage."
        },
        {
          title: "Zone Nodes x3 (ESP32 each)",
          detail: "Each zone has a dedicated ESP32 that reads local sensors and controls local actuators. This distributed architecture means a single node failure only affects one zone, and each node can operate autonomously in a safe fallback mode if communication with the central controller is lost."
        },
        {
          title: "Sensors per zone: DHT22, capacitive soil moisture, BH1750, MH-Z19",
          detail: "Each zone measures temperature and humidity (DHT22), soil moisture (capacitive probe), ambient light (BH1750 lux sensor), and CO2 concentration (MH-Z19 NDIR sensor). This comprehensive sensor suite enables the control system to maintain optimal growing conditions across all environmental variables."
        },
        {
          title: "Actuators: heater, motorized vent, exhaust fan, grow lights, solenoid valves",
          detail: "Each zone has relay-controlled actuators for heating, ventilation, supplemental lighting, and irrigation. The motorized roof vents provide passive cooling and humidity control, while the exhaust fan provides active air circulation when vents alone are insufficient."
        },
        {
          title: "Communication: MQTT over WiFi",
          detail: "MQTT provides a lightweight publish-subscribe messaging protocol between zone nodes and the central controller. This decoupled architecture means zones can continue operating in autonomous fallback mode if the MQTT broker goes down temporarily."
        },
        {
          title: "UPS / Battery Backup",
          detail: "A battery backup keeps the central controller and zone nodes running during brief power outages, preventing frost damage in winter. The UPS prioritizes powering the heaters since even a short period of freezing temperatures can destroy an entire crop."
        },
        {
          title: "Motorized Roof Vents with Wax Actuator Backup",
          detail: "Wax-type thermal actuators serve as a passive backup that opens roof vents when temperature exceeds a set point, requiring no electrical power. This provides critical overheating protection during extended power outages when the electronic controls are down."
        }
      ],
      keyDecisions: [
        {
          title: "PID control for temperature regulation",
          detail: "PID (Proportional-Integral-Derivative) control prevents the temperature oscillation that simple on/off bang-bang control causes. The proportional term responds to current error, the integral term eliminates steady-state offset, and the derivative term dampens overshoots, keeping temperature within a tight band around the setpoint."
        },
        {
          title: "Growth profiles define complete crop schedules",
          detail: "Each profile specifies day and night temperatures, photoperiod (hours of light), and irrigation frequency for a specific crop type. Users can select from built-in profiles for common crops or create custom ones, and the system automatically transitions between day and night modes."
        },
        {
          title: "Hysteresis on humidity control",
          detail: "The system humidifies below 50% and dehumidifies above 70%, with a dead band between those thresholds. This hysteresis prevents rapid cycling of the humidification system, which would waste energy and cause unnecessary wear on the equipment."
        },
        {
          title: "Weather forecast integration for proactive adjustments",
          detail: "The system checks the weather API and skips irrigation if rain is expected, pre-heats before a cold front arrives, and opens vents in advance of a hot day. This proactive approach saves energy and reduces plant stress compared to purely reactive control."
        },
        {
          title: "Sensor voting for fault detection",
          detail: "When 2 of 3 zone sensors agree on a measurement and one is an outlier, the system flags the outlier sensor as potentially failed and alerts the user. This prevents a single faulty sensor from causing incorrect control actions that could damage an entire zone of plants."
        }
      ],
      tradeoffs: [
        {
          title: "PID complexity vs. bang-bang simplicity",
          detail: "PID is more complex to implement and tune than simple on/off control, requiring careful selection of proportional, integral, and derivative gains for each zone. However, it avoids the temperature swings that stress plants and provides smoother, more energy-efficient operation."
        },
        {
          title: "Per-zone control cost vs. crop flexibility",
          detail: "Independent control per zone requires 3x the sensors and actuators of a single-zone system, significantly increasing hardware cost. However, it enables growing different crops simultaneously, such as tropical plants in one zone and cool-season vegetables in another."
        },
        {
          title: "Wax vent actuators as passive backup",
          detail: "Wax actuators respond to temperature changes through thermal expansion and require no power, making them a clever fail-safe. However, they respond slowly (approximately 15 minutes to fully open) and cannot be electronically controlled, so they serve only as a backup rather than a primary actuator."
        },
        {
          title: "Shared vs. per-zone CO2 sensor",
          detail: "NDIR CO2 sensors cost approximately $20 each, making three of them a significant portion of the budget. A single shared sensor with a sampling manifold reduces cost but introduces measurement delays and tubing that can affect accuracy."
        },
        {
          title: "MQTT broker dependency vs. autonomous fallback",
          detail: "MQTT adds a dependency on the broker running on the Raspberry Pi, but its publish-subscribe model cleanly decouples the zone nodes from the central controller. If the broker goes down, each zone node falls back to a safe autonomous mode using locally stored setpoints."
        }
      ]
    }
  },
  {
    id: "ged-5",
    domain: "engineering",
    difficulty: "hard",
    title: "Small-Scale Wind Turbine System",
    description: "Design a complete small-scale wind turbine system for off-grid power generation, including mechanical, electrical, and control subsystems.",
    constraints: [
      "Rated power: 1 kW at 12 m/s wind speed",
      "Cut-in speed: 3 m/s, survival speed: 50 m/s",
      "Battery charging (48V battery bank)",
      "Must handle turbulent and gusty conditions",
      "Tower height: 10-15 meters, tiltable for maintenance"
    ],
    hints: [
      "How do you protect the turbine in extreme wind?",
      "What generator type works best for variable-speed wind?",
      "How do you maximize energy capture at low wind speeds?"
    ],
    referenceSolution: {
      diagram: [
        "+-------------------------------------------------------------------+",
        "|              SMALL-SCALE WIND TURBINE SYSTEM                       |",
        "+-------------------------------------------------------------------+",
        "|                                                                   |",
        "|          Wind ======>                                             |",
        "|                                                                   |",
        "|      +---+  +---+  +---+                                         |",
        "|       \\\\   \\\\ |   | /   /    3 Fiberglass/Carbon Blades           |",
        "|        \\\\   \\\\|   |/   /     2.5m Rotor Diameter                  |",
        "|         +---+---+---+      TSR ~6-7                              |",
        "|             |                                                     |",
        "|         +---v-----------+                                         |",
        "|         | Hub (fixed    |                                         |",
        "|         | pitch, direct |                                         |",
        "|         | drive)        |                                         |",
        "|         +---+-----------+                                         |",
        "|             |                                                     |",
        "|         +---v-----------+    +-------------------+               |",
        "|         | Axial Flux PM |    | Furling Mechanism |               |",
        "|         | Generator     |<---| (tilts rotor out  |               |",
        "|         | 3-Phase AC    |    |  of wind above    |               |",
        "|         | ~1200 RPM     |    |  rated speed)     |               |",
        "|         +---+-----------+    +-------------------+               |",
        "|             |  3-Phase AC                                         |",
        "|         +---v-----------+    +-------------------+               |",
        "|         | Yaw: Passive  |    | Manual Brake:     |               |",
        "|         | Tail Vane +   |    | Short-circuit     |               |",
        "|         | Free Swivel   |    | generator phases  |               |",
        "|         +---+-----------+    +-------------------+               |",
        "|             |                                                     |",
        "|  +----------v-----------+                                         |",
        "|  | 12m Tilt-Up Tower    |   Gin-pole for raising/lowering        |",
        "|  | (Steel Tube + Guys)  |                                         |",
        "|  +----------+-----------+                                         |",
        "|             |  3-Phase AC                                         |",
        "|  +----------v-----------+                                         |",
        "|  | 3-Phase Bridge       |                                         |",
        "|  | Rectifier (AC->DC)   |                                         |",
        "|  +----------+-----------+                                         |",
        "|             |  DC                                                  |",
        "|  +----------v-----------+   +-------------------+                |",
        "|  | MPPT Charge          |-->| Dump Load         |                |",
        "|  | Controller           |   | (Resistive Heater)|                |",
        "|  +----------+-----------+   +-------------------+                |",
        "|             |                                                      |",
        "|  +----------v-----------+                                         |",
        "|  | 48V 200Ah LiFePO4   |                                         |",
        "|  | Battery Bank         |                                         |",
        "|  | (9.6 kWh storage)    |                                         |",
        "|  +----------------------+                                         |",
        "+-------------------------------------------------------------------+"
      ].join("\n"),
      summary: "Three-blade horizontal axis turbine with permanent magnet generator, passive yaw, furling overspeed protection, and MPPT charge controller for battery charging. The direct-drive axial flux generator eliminates the gearbox, which is the most common failure point in small turbines, while the passive furling mechanism provides reliable overspeed protection without any electronics. An MPPT charge controller tracks the optimal tip-speed ratio by varying electrical load, increasing annual energy capture by 20-30% compared to a simple rectifier-to-battery connection.",
      components: [
        {
          title: "Rotor: 3 Fiberglass/Carbon Fiber Blades",
          detail: "Three blades with a 2.5m rotor diameter, designed for a high lift-to-drag ratio and a tip speed ratio of 6-7. The blade airfoil profile is optimized for the expected wind speed range, with the root section providing structural strength and the tip section maximizing aerodynamic efficiency."
        },
        {
          title: "Hub: Fixed Pitch, Direct-Drive",
          detail: "The hub connects the blades directly to the generator shaft with no gearbox. Fixed pitch eliminates the complexity of variable pitch mechanisms, which require bearings, actuators, and control logic in the rotating frame. Direct drive means fewer moving parts and lower maintenance."
        },
        {
          title: "Generator: Axial Flux Permanent Magnet Alternator",
          detail: "A 3-phase axial flux PM generator rated at approximately 1200 RPM provides high efficiency across a wide speed range. The axial flux topology has a short axial length and large diameter, which suits the low-speed direct-drive application and can be built with readily available neodymium magnets."
        },
        {
          title: "Yaw System: Passive Tail Vane",
          detail: "A tail vane and free-swivel bearing on the tower top keep the rotor pointed into the wind without any motors or sensors. This passive approach is maintenance-free and has no failure mode that could leave the turbine crosswind, which would cause destructive vibrations."
        },
        {
          title: "Overspeed Protection: Furling Mechanism",
          detail: "An offset pivot between the rotor and tail vane causes the rotor to tilt out of the wind when aerodynamic thrust exceeds a calibrated spring force. This purely mechanical protection activates reliably without electronics and fails safe, since the spring always returns the rotor to the wind when speeds drop."
        },
        {
          title: "Tower: 12m Tilt-Up Steel Tube",
          detail: "A steel tube tower with guy wires for lateral stability, designed for gin-pole assisted raising and lowering. The tilt-up design allows all maintenance to be performed at ground level without climbing, which is critical for safety and practical for a small installation."
        },
        {
          title: "Rectifier: 3-Phase Bridge",
          detail: "Converts the variable-frequency 3-phase AC from the generator to DC for the charge controller. The bridge rectifier is simple, efficient, and has no active components to fail, making it one of the most reliable parts of the electrical system."
        },
        {
          title: "MPPT Charge Controller",
          detail: "Matches the turbine output to the battery bank voltage for maximum power extraction by varying the electrical load seen by the generator. By tracking the optimal tip-speed ratio, the MPPT controller increases annual energy capture by 20-30% compared to connecting directly to the battery."
        },
        {
          title: "Battery Bank: 48V 200Ah LiFePO4 (9.6 kWh)",
          detail: "LiFePO4 chemistry provides 3000+ charge cycles, excellent thermal stability, and no risk of thermal runaway. The 9.6 kWh capacity stores enough energy to cover overnight consumption and calm periods, bridging the intermittency inherent in wind power."
        },
        {
          title: "Dump Load: Resistive Heater Bank",
          detail: "When batteries are full, excess power is diverted to resistive heating elements to prevent the turbine from overspeeding under no-load conditions. This serves both as a safety mechanism and a useful way to capture excess energy for water or space heating."
        },
        {
          title: "Manual Brake: Generator Phase Short-Circuit",
          detail: "Shorting the generator phases together creates high braking torque that stops the rotor for maintenance. This electromagnetic brake requires no mechanical friction components and can be engaged from ground level via a switch in the controller enclosure."
        }
      ],
      keyDecisions: [
        {
          title: "Direct-drive eliminates gearbox failures",
          detail: "Gearboxes are the most common failure point in small wind turbines due to the constant torque reversals and vibration they endure. Direct-drive coupling between rotor and generator eliminates this failure mode entirely, at the cost of requiring a larger-diameter generator."
        },
        {
          title: "Axial flux PM generator for variable-speed efficiency",
          detail: "The axial flux topology maintains high efficiency across a wide RPM range, which is essential for a variable-speed wind turbine. Its flat form factor integrates naturally behind the rotor hub, and the permanent magnet design requires no external excitation or slip rings for the field winding."
        },
        {
          title: "Three blades for balanced operation",
          detail: "Three blades provide a good balance between aerodynamic efficiency (tip speed ratio of 6-7), structural balance, and noise. Two-blade designs are noisier and create destructive gyroscopic forces during yaw, while single-blade designs need a counterweight and have poor aesthetics."
        },
        {
          title: "Passive furling for overspeed protection",
          detail: "Furling is a purely mechanical overspeed protection mechanism that requires no electronics, sensors, or power to operate. It fails safe because the mechanism is always spring-loaded to return to normal operation, unlike electronic braking which fails dangerous if the controller loses power."
        },
        {
          title: "MPPT tracks optimal tip-speed ratio",
          detail: "By varying the electrical load, the MPPT controller keeps the rotor spinning at the optimal tip-speed ratio across different wind speeds. This increases annual energy capture by 20-30% compared to a fixed-load approach, which is a significant improvement for the cost of the controller."
        }
      ],
      tradeoffs: [
        {
          title: "Direct-drive vs. geared generator",
          detail: "Direct-drive means a larger generator diameter with more magnets, increasing upfront cost. A geared system uses a smaller, cheaper generator but introduces the gearbox as a maintenance-intensive failure point. For small turbines where simplicity and reliability are paramount, direct-drive wins."
        },
        {
          title: "Fixed pitch vs. variable pitch blades",
          detail: "Fixed pitch is far simpler and cheaper but cannot optimize blade angle for all wind speeds, sacrificing some efficiency at off-design conditions. Variable pitch can extract more energy and provide active overspeed control but adds enormous mechanical complexity, bearings, and actuators in the rotating hub."
        },
        {
          title: "Furling vs. active braking for overspeed",
          detail: "Furling is simple and reliable but sacrifices energy capture in high winds by turning the rotor away. Active electronic or mechanical braking can capture more energy in high winds but has failure modes that could allow the turbine to overspeed destructively."
        },
        {
          title: "LiFePO4 vs. lead-acid batteries",
          detail: "LiFePO4 costs approximately three times more upfront than lead-acid but lasts three times longer (3000+ vs. 1000 cycles) and is significantly lighter. Lead-acid is cheaper initially and more tolerant of cold temperatures, making it viable for budget-constrained installations."
        },
        {
          title: "Tilt-up tower vs. guyed lattice",
          detail: "A tilt-up tower is easy to maintain since it can be lowered to ground level, but it is less rigid than a guyed lattice tower at the same height. A lattice tower provides superior rigidity and can reach greater heights, but requires climbing for maintenance."
        }
      ]
    }
  },
  {
    id: "ged-6",
    domain: "engineering",
    difficulty: "hard",
    title: "Autonomous Delivery Robot Platform",
    description: "Design the complete system architecture for a sidewalk delivery robot that can navigate urban environments to deliver packages.",
    constraints: [
      "Payload: up to 15 kg",
      "Range: 10 km on a single charge",
      "Max speed: 6 km/h (pedestrian speed)",
      "Navigate sidewalks, cross streets, avoid obstacles",
      "Weatherproof operation (rain, -10\u00b0C to 40\u00b0C)",
      "Remote monitoring and intervention capability"
    ],
    hints: [
      "What sensor fusion approach handles diverse urban obstacles?",
      "How do you handle curb transitions and uneven sidewalks?",
      "What's your strategy for crossing intersections safely?"
    ],
    referenceSolution: {
      diagram: [
        "+-------------------------------------------------------------------+",
        "|           AUTONOMOUS DELIVERY ROBOT PLATFORM                       |",
        "+-------------------------------------------------------------------+",
        "|                                                                   |",
        "|  PERCEPTION LAYER                                                 |",
        "|  +------------+ +----------------+ +------------------+          |",
        "|  | 2D LiDAR   | | Stereo Camera  | | Ultrasonic x8    |          |",
        "|  | (RPLidar A3)| | (RealSense     | | (Bumper Zone     |          |",
        "|  | 360 deg     | |  D435) Front   | |  Close-Range)    |          |",
        "|  +------+-----+ +-------+--------+ +--------+---------+          |",
        "|         |               |                    |                    |",
        "|         +-------+-------+--------------------+                    |",
        "|                 v                                                  |",
        "|  +-----------------------------+   +---------------------+       |",
        "|  | NVIDIA Jetson Orin Nano     |   | RTK-GPS + IMU       |       |",
        "|  | - Obstacle Detection        |<--| (BNO055)            |       |",
        "|  | - Path Planning             |   | + Wheel Odometry    |       |",
        "|  | - Object Classification     |   | + Visual Odometry   |       |",
        "|  | - Motor Control             |   | = Fused Localization|       |",
        "|  +-------+----------+----------+   +---------------------+       |",
        "|          |          |                                              |",
        "|  ACTUATION          |  COMMUNICATION                              |",
        "|  +------v------+    |  +------------------+                      |",
        "|  | 4 Hub Motors |    +->| 4G/LTE Modem    |                      |",
        "|  | (48V BLDC)   |      | - Telemetry      |                      |",
        "|  | Front + Rear |      | - Remote Control  |                      |",
        "|  +------+------+      | - Status Updates  |                      |",
        "|         |              +------------------+                      |",
        "|  +------v------+                                                  |",
        "|  | 6-Wheel      |   +---------------------------+                |",
        "|  | Rocker-Bogie |   | Cargo Bay                 |                |",
        "|  | Chassis      |   | - Insulated, Lockable     |                |",
        "|  | (Curb-Ready) |   | - Electronic Latch        |                |",
        "|  +-------------+   | - App/PIN Unlock           |                |",
        "|                     +---------------------------+                |",
        "|  +----------------------------+                                   |",
        "|  | 48V 30Ah LiFePO4 (~1.4kWh)|  ~15km range with payload       |",
        "|  +----------------------------+                                   |",
        "|                                                                   |",
        "|  SAFETY: LED strips + Speaker + E-Stop Button                    |",
        "+-------------------------------------------------------------------+"
      ].join("\n"),
      summary: "Six-wheeled differential-drive platform with multi-sensor perception (LiDAR, cameras, ultrasonics), GPS/IMU navigation with pre-mapped routes, and 4G teleoperation fallback. The rocker-bogie suspension handles curbs up to 10cm without active articulation, while the layered perception stack combines LiDAR for mapping, stereo cameras for object classification, and ultrasonics for last-centimeter safety. When the autonomy system encounters a situation it cannot handle confidently, it stops and requests remote teleoperation via the 4G link.",
      components: [
        {
          title: "Chassis: 6-Wheel Rocker-Bogie Suspension",
          detail: "The rocker-bogie mechanism, proven on Mars rovers, allows all six wheels to maintain ground contact over uneven terrain and curbs up to 10cm. The aluminum frame provides a rigid, lightweight structure that supports the 15kg payload plus all electronics without exceeding the target weight budget."
        },
        {
          title: "Drive System: 4 Hub Motors, 48V Brushless",
          detail: "Four hub motors on the front and rear axles provide differential steering and sufficient torque for curb climbing, while the two passive middle wheels carry payload weight. Hub motors eliminate drivetrain complexity (chains, belts, gears) and provide independent speed control for precise steering."
        },
        {
          title: "Battery: 48V 30Ah LiFePO4 (~1.4 kWh)",
          detail: "Provides approximately 15km range at 6 km/h with full payload, exceeding the 10km requirement with a comfortable margin. LiFePO4 chemistry is chosen for its thermal stability across the -10 to 40 degree Celsius operating range and its tolerance for the vibration environment of sidewalk travel."
        },
        {
          title: "Perception: 2D LiDAR (RPLidar A3)",
          detail: "Provides 360-degree scanning for obstacle detection and simultaneous localization and mapping (SLAM). The LiDAR creates a real-time occupancy grid of the surroundings, detecting obstacles like bollards, pedestrians, and parked vehicles at distances up to 25 meters."
        },
        {
          title: "Perception: Stereo Camera (Intel RealSense D435)",
          detail: "Front-facing stereo camera provides both depth information and RGB imagery for object classification. The depth stream complements LiDAR by detecting objects like overhanging branches or glass doors that LiDAR may miss, while the RGB stream enables the neural network to classify objects as pedestrians, bicycles, or static obstacles."
        },
        {
          title: "Perception: Ultrasonic Sensors x8",
          detail: "Eight ultrasonic sensors around the bumper zone provide close-range (0-50cm) obstacle detection as a final safety layer. These are the last line of defense before physical contact, triggering an immediate stop if any object enters the bumper zone regardless of what LiDAR and cameras report."
        },
        {
          title: "Localization: RTK-GPS + IMU + Odometry Fusion",
          detail: "RTK-GPS provides centimeter-level position accuracy, the BNO055 IMU provides orientation and tilt detection for ramp and curb awareness, and wheel plus visual odometry bridge GPS gaps. An extended Kalman filter fuses all sources into a robust position estimate."
        },
        {
          title: "Compute: NVIDIA Jetson Orin Nano",
          detail: "Runs the full perception pipeline, path planning, and motor control on a single compact board. The GPU acceleration is essential for running the object detection neural network at the frame rates needed for safe pedestrian-speed navigation in real time."
        },
        {
          title: "Communication: 4G/LTE Module",
          detail: "Provides continuous telemetry upload, remote control capability, and status updates to the fleet management system. The 4G link enables a remote operator to take control when the autonomy stack encounters a situation it cannot resolve, such as construction zones or unusual obstacles."
        },
        {
          title: "Cargo Bay: Insulated, Lockable Compartment",
          detail: "An insulated cargo compartment with an electronic latch that can be unlocked via the customer app or a one-time PIN code. The insulation maintains food temperature during delivery, and the electronic lock prevents theft while allowing contactless delivery."
        },
        {
          title: "Safety Systems: LEDs, Speaker, E-Stop",
          detail: "LED strips around the chassis increase visibility to pedestrians and vehicles, especially in low light. An audible speaker provides proximity alerts and status indications, while a physical emergency stop button allows any bystander to halt the robot immediately."
        }
      ],
      keyDecisions: [
        {
          title: "Rocker-bogie suspension for terrain handling",
          detail: "The rocker-bogie mechanism handles curbs and rough surfaces passively without active articulation, reducing mechanical complexity and failure modes. This design ensures all wheels maintain ground contact for maximum traction, which is critical when carrying a 15kg payload over uneven sidewalks."
        },
        {
          title: "Layered sensor fusion strategy",
          detail: "LiDAR handles mapping and obstacle detection at medium range, cameras provide classification to distinguish pedestrians from bollards, and ultrasonics provide last-centimeter safety. This layered approach means no single sensor failure leaves the robot blind, and each sensor type covers the weaknesses of the others."
        },
        {
          title: "Pre-mapped routes with RTK-GPS waypoints",
          detail: "Routes are surveyed and mapped in advance rather than relying on fully autonomous exploration. This dramatically improves reliability because the robot knows the expected environment and can detect anomalies, rather than trying to understand an entirely novel scene from scratch."
        },
        {
          title: "Camera-based intersection crossing protocol",
          detail: "At intersections, the robot stops, uses cameras to detect traffic signal state, waits for a safe gap in traffic, and crosses at maximum speed. This conservative approach prioritizes safety over speed, with a fallback to request remote operator assistance if the signal state cannot be determined confidently."
        },
        {
          title: "Remote teleoperation as confidence fallback",
          detail: "When the autonomy system's confidence drops below a configurable threshold, the robot stops and requests human intervention via the 4G link. This ensures the robot never attempts a maneuver it is uncertain about, which is essential for public safety and regulatory compliance."
        }
      ],
      tradeoffs: [
        {
          title: "6-wheel vs. 4-wheel chassis",
          detail: "Six wheels add mechanical complexity and weight but dramatically improve curb and terrain handling compared to a four-wheel design. For a sidewalk robot that must handle curbs dozens of times per delivery, the improved mobility justifies the added complexity."
        },
        {
          title: "RTK-GPS accuracy vs. cost",
          detail: "RTK-GPS provides centimeter-level accuracy but requires a base station or correction service subscription at approximately $50 per month. Standard GPS with 2-3 meter accuracy would be cheaper but insufficient for navigating narrow sidewalks reliably."
        },
        {
          title: "Jetson Orin power draw vs. perception capability",
          detail: "The Jetson Orin draws approximately 15W, which is significant for a battery-powered platform, reducing range by roughly 10%. However, lighter compute platforms cannot run the neural networks needed for real-time object classification, which would require simpler and less safe perception strategies."
        },
        {
          title: "Pre-mapped routes vs. fully autonomous exploration",
          detail: "Pre-mapped routes limit the robot to surveyed areas and require upfront mapping work, but are far more reliable than fully autonomous navigation in complex urban environments. The mapping investment pays off in dramatically higher delivery success rates and fewer teleoperation interventions."
        },
        {
          title: "4G connectivity dependency vs. offline capability",
          detail: "The 4G link is essential for teleoperation fallback, but creates a dependency on cellular coverage. Caching route data and running in autonomous-only mode for brief offline segments provides a partial mitigation, but the robot should not enter areas with known dead zones."
        },
        {
          title: "Regulatory and legal compliance constraints",
          detail: "Sidewalk robot regulations vary significantly by city, with some requiring human escorts and others banning sidewalk robots entirely. This non-technical constraint may be the biggest factor in determining where the robot can actually operate, regardless of its technical capabilities."
        }
      ]
    }
  },
  {
    id: "ged-7",
    domain: "engineering",
    difficulty: "easy",
    title: "Smart Bike Lock",
    description: "Design a smart bike lock that can be unlocked via phone, tracks location if stolen, and alerts the owner of tampering.",
    constraints: [
      "U-lock form factor with hardened steel shackle",
      "BLE for phone unlock, GPS for tracking",
      "Battery life: 3+ months on a single charge",
      "Accelerometer-based tamper detection",
      "Weatherproof (IP67)"
    ],
    hints: [
      "How do you balance GPS tracking with battery life?",
      "What locking mechanism can be electronically actuated?",
      "How do you handle the case where the phone is dead?"
    ],
    referenceSolution: {
      diagram: [
        "+-----------------------------------------------------------+",
        "|                    SMART BIKE LOCK                        |",
        "+-----------------------------------------------------------+",
        "|                                                           |",
        "|  +---------------------------------------------------+   |",
        "|  |  Hardened Steel Shackle (16mm)                     |   |",
        "|  |  +-----+                               +-----+    |   |",
        "|  |  |Lock |                               |Lock |    |   |",
        "|  |  |Point|                               |Point|    |   |",
        "|  |  +--+--+                               +--+--+    |   |",
        "|  +-----|-----------------------------------|------+   |",
        "|        |       CROSSBAR ELECTRONICS         |         |",
        "|  +-----v-----------------------------------v------+   |",
        "|  |                                                |   |",
        "|  |  +------------------+   +------------------+   |   |",
        "|  |  | Motorized Pin /  |   | nRF52840 MCU     |   |   |",
        "|  |  | Disc Detainer    |   | - BLE 5.0        |   |   |",
        "|  |  | (Double-Lock)    |   | - Sleep Manager  |   |   |",
        "|  |  +------------------+   +----+----+--------+   |   |",
        "|  |                              |    |            |   |",
        "|  |  +------------------+   +----v-+  +--v-----+  |   |",
        "|  |  | LIS2DH12 Accel  |   |GPS/  |  |100dB   |  |   |",
        "|  |  | (Wake-on-Motion) |   |LTE-M |  |Buzzer  |  |   |",
        "|  |  | ~2uA sleep      |   |u-blox|  |        |  |   |",
        "|  |  +------------------+   +------+  +--------+  |   |",
        "|  |                                                |   |",
        "|  |  +------------------+   +------------------+   |   |",
        "|  |  | 18650 Li-ion     |   | Backup Physical  |   |   |",
        "|  |  | 3400mAh USB-C   |   | Keyhole          |   |   |",
        "|  |  +------------------+   +------------------+   |   |",
        "|  |                                                |   |",
        "|  +------------------------------------------------+   |",
        "|                                                        |",
        "|  Phone App <---BLE 5.0---> Lock (challenge-response)   |",
        "+-----------------------------------------------------------+"
      ].join("\n"),
      summary: "Motorized locking mechanism in the crossbar, BLE for daily unlock, GPS/cellular module that activates only on tamper detection to preserve battery. The nRF52840 MCU spends most of its time in deep sleep at microamp-level current draw, waking only when the accelerometer detects motion or the BLE radio receives an unlock request. GPS and cellular are powered down entirely during normal operation and only activate when tampering is detected, which is the key architectural decision that enables 3+ months of battery life.",
      components: [
        {
          title: "Hardened Steel Shackle",
          detail: "A 16mm diameter hardened steel shackle provides resistance to bolt cutters and angle grinders. The thicker shackle diameter is critical because it forces an attacker to use a larger bolt cutter with more leverage, making theft significantly more difficult and time-consuming."
        },
        {
          title: "Locking Mechanism: Motorized Pin/Disc Detainer",
          detail: "A motorized pin or disc detainer mechanism in the crossbar double-locks both shackle ends simultaneously. The motorized actuation is quieter and more reliable than a solenoid, and double-locking both ends means cutting one side of the shackle does not free the lock."
        },
        {
          title: "MCU (nRF52840)",
          detail: "The nRF52840 handles BLE communication, accelerometer reading, and power management. It was chosen for its ultra-low-power sleep modes (sub-microamp with RTC wake), integrated BLE 5.0 radio, and sufficient flash memory to store cryptographic keys and firmware update capability."
        },
        {
          title: "BLE 5.0 Encrypted Connection",
          detail: "BLE 5.0 provides the daily unlock mechanism with a challenge-response authentication protocol. The phone sends a signed nonce to the lock, which verifies the signature against a stored public key, preventing replay attacks even if the BLE traffic is captured."
        },
        {
          title: "GPS/Cellular Module (u-blox SARA + GNSS)",
          detail: "A combined GPS and LTE-M module activates only when tamper is detected, sending the lock location to the owner via the cellular network. LTE-M was chosen over regular LTE for its lower power draw, better building penetration, and design specifically for IoT applications with infrequent data transmission."
        },
        {
          title: "Accelerometer (LIS2DH12)",
          detail: "The accelerometer runs in ultra-low-power mode at approximately 2 microamps, with a hardware interrupt that wakes the main MCU when motion exceeds a configurable threshold. This motion detection is the trigger for the tamper alert sequence without requiring the MCU to poll continuously."
        },
        {
          title: "Buzzer (100dB)",
          detail: "A loud piezo buzzer sounds an alarm when tampering is detected, serving as both a deterrent and an alert to nearby people. The 100dB level is comparable to a car alarm and is intended to draw attention and discourage the thief from continuing."
        },
        {
          title: "Battery: 18650 Li-ion (3400mAh) with USB-C Charging",
          detail: "A single 18650 cell provides high energy density in a form factor that fits within the crossbar. USB-C charging is universally available and allows recharging with the same cable used for phones, eliminating the need for a proprietary charger."
        },
        {
          title: "Backup Physical Keyhole",
          detail: "A traditional key cylinder provides manual override when the battery is dead or the phone is unavailable. This is an essential safety feature because an electronic-only lock would leave the owner stranded if either the lock battery or phone battery dies."
        }
      ],
      keyDecisions: [
        {
          title: "GPS only activates on tamper detection",
          detail: "GPS draws approximately 30mA continuously, which would drain a 3400mAh battery in about 4 days. By activating GPS only when the accelerometer detects tampering, the system can achieve 3+ months of battery life during normal locked operation while still providing location tracking when it matters most."
        },
        {
          title: "BLE challenge-response authentication",
          detail: "The phone sends a signed nonce (random number) to the lock, which verifies the digital signature against a stored public key before unlocking. This prevents replay attacks where an attacker could record a BLE unlock signal and play it back later to open the lock."
        },
        {
          title: "Accelerometer in hardware interrupt mode",
          detail: "The LIS2DH12 accelerometer operates in low-power mode at approximately 2 microamps with a hardware interrupt on motion threshold. This allows the main MCU to remain in deep sleep (sub-microamp) until physically disturbed, which is the foundation of the 3-month battery life target."
        },
        {
          title: "LTE-M over regular LTE for cellular",
          detail: "LTE-M draws less power per transmission, has better signal penetration through buildings and underground parking structures, and is specifically designed for IoT devices that send small amounts of data infrequently. The tradeoff is lower bandwidth, but a GPS coordinate only needs a few bytes."
        },
        {
          title: "Physical key backup is mandatory",
          detail: "Any electronic lock must have a manual override because electronics can fail in ways a mechanical lock cannot. The physical key ensures the owner can always access their bike, even if both the lock battery and phone are dead simultaneously."
        }
      ],
      tradeoffs: [
        {
          title: "GPS on-demand vs. continuous tracking",
          detail: "Activating GPS only on tamper means no continuous location history, so a thief who moves the bike without triggering the accelerometer threshold could evade tracking. However, continuous GPS would reduce battery life from months to days, which is an unacceptable tradeoff for daily usability."
        },
        {
          title: "Motorized lock vs. solenoid",
          detail: "A motorized lock mechanism is quieter and more reliable than a solenoid but draws more current per actuation event. Since unlock events happen only a few times per day, the per-event current draw is negligible compared to the sleep-mode power budget."
        },
        {
          title: "BLE range vs. NFC security",
          detail: "BLE has a range of approximately 10 meters, allowing convenient approach-to-unlock from a short distance. NFC would require physically touching the lock to the phone, which is more secure against relay attacks but less convenient for daily use."
        },
        {
          title: "Alarm loudness vs. false alarm annoyance",
          detail: "A 100dB alarm is effective at deterring thieves and alerting bystanders, but may cause complaints if false alarms occur from wind or accidental bumps. The accelerometer threshold must be carefully tuned to distinguish real tampering from environmental vibration."
        },
        {
          title: "LTE-M subscription ongoing cost",
          detail: "LTE-M cellular connectivity adds an ongoing cost of approximately $2-5 per month for the data plan. This is a recurring expense that some users may not want, but it enables the critical stolen-bike tracking feature that differentiates the product from a standard lock."
        }
      ]
    }
  },
  {
    id: "ged-8",
    domain: "engineering",
    difficulty: "medium",
    title: "Water Quality Monitoring Buoy",
    description: "Design an autonomous floating buoy that continuously monitors water quality in a lake or river and transmits data to a cloud dashboard.",
    constraints: [
      "Measure: pH, dissolved oxygen, turbidity, temperature, conductivity",
      "Solar-powered, operate year-round",
      "Cellular connectivity for remote data upload",
      "Survive storms, ice, and vandalism",
      "Calibration interval: 3+ months without human intervention"
    ],
    hints: [
      "How do you prevent biofouling on sensors?",
      "How do you anchor the buoy while allowing for water level changes?",
      "What data transmission schedule balances power and timeliness?"
    ],
    referenceSolution: {
      diagram: [
        "+-----------------------------------------------------------+",
        "|           WATER QUALITY MONITORING BUOY                   |",
        "+-----------------------------------------------------------+",
        "|                                                           |",
        "|          +--+--+                                          |",
        "|          | Nav  |  Navigation Light                       |",
        "|          | Light|  (solar-powered LED flasher)            |",
        "|          +--+--+                                          |",
        "|             |                                             |",
        "|       +-----+------+                                     |",
        "|       | 20W Solar  |  Marine-grade panel                 |",
        "|       | Panel      |  on mast above waterline            |",
        "|       +-----+------+                                     |",
        "|             |                                             |",
        "|  +----------v-----------+   +------------------+         |",
        "|  |  Electronics Housing |   | Cellular Modem   |         |",
        "|  |  (Above Waterline)   |   | (4G/LTE-M)      |         |",
        "|  |  +----------------+  |   | Hourly Uploads   |         |",
        "|  |  | MCU (ESP32/    |  |   +------------------+         |",
        "|  |  | STM32)         |  |                                |",
        "|  |  +-------+--------+  |   +------------------+         |",
        "|  |  | MPPT Charge    |  |   | 12V 20Ah LiFePO4|         |",
        "|  |  | Controller     |  |   | (3+ days without |         |",
        "|  |  +----------------+  |   |  sun)            |         |",
        "|  +-----------+----------+   +------------------+         |",
        "|              |                                            |",
        "| ~~~~~~~~~~~~~|~~ WATERLINE ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~|",
        "|              |                                            |",
        "|  +-----------v----------+                                |",
        "|  | Buoy Hull            |  Rotomolded PE, foam-filled    |",
        "|  | (Yellow, Unsinkable) |                                |",
        "|  +-----------+----------+                                |",
        "|              |                                            |",
        "|  +-----------v----------+                                |",
        "|  | Sensor Pod           |  Below waterline               |",
        "|  | - pH Probe           |  Copper mesh anti-fouling      |",
        "|  | - DO Sensor          |  + mechanical wiper            |",
        "|  | - Turbidity Sensor   |                                |",
        "|  | - Temp Probe         |                                |",
        "|  | - Conductivity Probe |                                |",
        "|  +-----------+----------+                                |",
        "|              |                                            |",
        "|       +------+------+                                    |",
        "|       | Slack Chain  |  Accommodates water level changes |",
        "|       +------+------+                                    |",
        "|              |                                            |",
        "|       +------v------+                                    |",
        "|       | Mushroom    |  Heavy anchor on lake/river bed    |",
        "|       | Anchor      |                                    |",
        "|       +-------------+                                    |",
        "+-----------------------------------------------------------+"
      ].join("\n"),
      summary: "Marine-grade buoy with sensor pod submerged below waterline, solar panel and electronics above, cellular modem for hourly data uploads, and anti-fouling mechanisms for long-term deployment. The sensor pod is kept at a consistent depth below the waterline regardless of wave action, while copper mesh and a mechanical wiper system combat the biofouling that would otherwise degrade sensor accuracy within weeks. A slack chain mooring accommodates seasonal water level changes of several meters while keeping the buoy positioned within its designated monitoring area.",
      components: [
        {
          title: "Buoy Hull: Rotomolded Polyethylene, Foam-Filled",
          detail: "The hull is rotomolded from UV-resistant polyethylene and filled with closed-cell foam, making it unsinkable even if the outer shell is punctured. The yellow color provides high visibility to boaters, and the material withstands UV degradation, ice impact, and occasional collisions."
        },
        {
          title: "Sensor Pod: pH, DO, Turbidity, Temperature, Conductivity",
          detail: "Five probes are housed in a submerged pod below the waterline, keeping them at a consistent measurement depth regardless of waves. The pod is accessible from the surface for maintenance by lifting it on a cable, avoiding the need for divers."
        },
        {
          title: "Anti-Fouling System: Copper Mesh + Wiper",
          detail: "A copper mesh cage around the sensor pod inhibits marine growth through the natural biocidal properties of copper ions. A mechanical wiper periodically cleans the optical face of the turbidity sensor, which is the probe most sensitive to biofilm buildup."
        },
        {
          title: "MCU (ESP32 or STM32)",
          detail: "Reads all five sensor probes, manages power states, schedules cellular transmissions, and handles remote configuration commands. The MCU spends most of its time in sleep mode, waking on a timer to take readings and periodically to transmit data."
        },
        {
          title: "Solar Panel (20W) Marine-Grade",
          detail: "A 20W panel mounted on a mast above the waterline provides sufficient power for year-round operation at most latitudes. Marine-grade construction with tempered glass and sealed junction box withstands salt spray, bird droppings, and storm impacts."
        },
        {
          title: "Battery Bank: 12V 20Ah LiFePO4",
          detail: "Provides 3+ days of autonomous operation without any solar input, bridging cloudy periods and short winter days. LiFePO4 chemistry is chosen for its wide temperature tolerance and lack of outgassing, which is important in the sealed electronics enclosure."
        },
        {
          title: "MPPT Charge Controller",
          detail: "Optimizes solar energy harvesting by tracking the maximum power point of the solar panel across varying light and temperature conditions. This is especially important during winter months when solar output is marginal and every watt counts."
        },
        {
          title: "Cellular Modem (4G/LTE-M)",
          detail: "Uploads sensor data hourly and receives remote configuration commands such as changed sampling intervals or calibration offsets. LTE-M is chosen over standard 4G for lower power consumption and better coverage over water, where cell towers may be distant."
        },
        {
          title: "Mooring: Mushroom Anchor with Slack Chain",
          detail: "A heavy mushroom anchor sits on the bottom while a slack chain allows the buoy to rise and fall with water level changes. The chain length is sized for the maximum expected water level variation, with enough slack to prevent the buoy from submerging during floods."
        },
        {
          title: "Navigation Light: Solar-Powered LED Flasher",
          detail: "A self-contained solar LED flasher on top of the mast provides nighttime visibility to boaters, which is legally required for any obstruction in navigable waters. It operates independently of the main electronics to ensure it remains functional even if the primary system fails."
        }
      ],
      keyDecisions: [
        {
          title: "Sensor pod below waterline for consistent depth",
          detail: "Mounting the sensors below the waterline ensures they remain at a consistent measurement depth regardless of wave action and water level changes. This eliminates depth-related variability from the data and keeps sensors continuously submerged, avoiding air exposure that can damage some probe types."
        },
        {
          title: "Copper anti-fouling is passive and proven",
          detail: "Copper mesh has been used for centuries to prevent marine growth on ship hulls and is well-understood. It provides continuous protection without power consumption, mechanical complexity, or consumable chemicals, making it ideal for a long-deployment autonomous system."
        },
        {
          title: "Hourly data uploads balance power and timeliness",
          detail: "Twenty-four data points per day is sufficient for identifying water quality trends, while the cellular modem only needs to power on briefly each hour. Real-time streaming would require the modem to stay powered continuously, consuming approximately 100mA that would overwhelm the solar power budget."
        },
        {
          title: "LiFePO4 over lead-acid for sealed enclosure",
          detail: "LiFePO4 batteries produce no hydrogen gas during charging, which is critical in the sealed electronics enclosure where gas buildup could cause an explosion. They also handle the temperature extremes of outdoor year-round deployment better than standard lithium-ion."
        },
        {
          title: "Slack chain mooring for water level accommodation",
          detail: "A slack chain allows the buoy to rise and fall freely with water level changes that may span several meters seasonally. A taut mooring line would pull the buoy underwater during high water or leave the sensor pod exposed during low water, both of which would compromise data collection."
        }
      ],
      tradeoffs: [
        {
          title: "Copper anti-fouling vs. regulatory restrictions",
          detail: "Copper anti-fouling works well and is passive, but some jurisdictions regulate copper release into waterways due to toxicity to aquatic organisms. In restricted areas, alternative approaches like UV-C LEDs or ultrasonic anti-fouling can be used, though they consume power and are less proven."
        },
        {
          title: "Upload frequency vs. power budget",
          detail: "More frequent uploads give faster alerts for pollution events but drain the cellular modem battery faster. Hourly uploads are a reasonable compromise, with an option for event-triggered immediate alerts when a reading exceeds a configurable threshold."
        },
        {
          title: "Multi-parameter sonde vs. individual sensors",
          detail: "Professional multi-parameter sondes like the YSI EXO series provide excellent accuracy and built-in anti-fouling but cost $5000 or more. Individual sensors total approximately $500 and are replaceable individually, but require more wiring, calibration effort, and custom integration."
        },
        {
          title: "Larger solar panel vs. wind loading",
          detail: "A larger solar panel extends winter operation and provides more power margin, but increases wind loading on the mast, which stresses the mooring and can cause the buoy to heel over in storms. The 20W panel is a compromise between power generation and physical robustness."
        },
        {
          title: "Sealed enclosure vs. field maintenance",
          detail: "A fully sealed IP67 electronics enclosure is reliable and weather-resistant but makes field maintenance and sensor calibration difficult. A gasketed hatch with quick-release clamps provides a compromise, but each seal point is a potential water ingress failure mode."
        }
      ]
    }
  },
  {
    id: "ged-9",
    domain: "engineering",
    difficulty: "hard",
    title: "CNC Router / 3-Axis Mill",
    description: "Design a desktop CNC router capable of milling aluminum, wood, and plastic with reasonable precision for prototyping.",
    constraints: [
      "Work area: 300 \u00d7 400 \u00d7 80mm",
      "Positional accuracy: \u00b10.05mm",
      "Spindle: capable of milling 6061 aluminum at reasonable feeds",
      "Fully enclosed for chip containment and safety",
      "Budget: < $2000 for materials"
    ],
    hints: [
      "What frame material gives sufficient rigidity for aluminum milling?",
      "How do you achieve \u00b10.05mm accuracy with affordable components?",
      "What spindle type balances power, speed, and cost?"
    ],
    referenceSolution: {
      diagram: [
        "+-------------------------------------------------------------------+",
        "|                 CNC ROUTER / 3-AXIS MILL                          |",
        "+-------------------------------------------------------------------+",
        "|                                                                   |",
        "|  +-----------------------------------------------------------+   |",
        "|  | Polycarbonate Enclosure (Safety + Chip Containment)       |   |",
        "|  |                                                           |   |",
        "|  |     Z-Axis (Vertical)                                     |   |",
        "|  |     +--+--+                                               |   |",
        "|  |     |  |  | Ball Screw 1605                               |   |",
        "|  |     |  |  | + NEMA 23 Stepper                             |   |",
        "|  |     |  |  | + SBR20 Linear Rails                          |   |",
        "|  |     +--v--+                                               |   |",
        "|  |     +--------+                                            |   |",
        "|  |     | 1.5kW  |  Water-Cooled ER11 Spindle                 |   |",
        "|  |     | Spindle|  24000 RPM, VFD Controlled                 |   |",
        "|  |     +---+----+                                            |   |",
        "|  |         |                                                 |   |",
        "|  |  =======v========= Gantry (Aluminum Plates) =========   |   |",
        "|  |  ||                                                 ||   |   |",
        "|  |  || Y-Axis Ball Screw     Work Area: 300x400x80mm  ||   |   |",
        "|  |  || + SBR20 Rails         +-------------------+     ||   |   |",
        "|  |  ||                        | Workpiece         |     ||   |   |",
        "|  |  ||                        | + T-slot Table    |     ||   |   |",
        "|  |  ||                        +-------------------+     ||   |   |",
        "|  |  ||                                                 ||   |   |",
        "|  |  ====== X-Axis Ball Screw + SBR20 Rails ============   |   |",
        "|  |                                                           |   |",
        "|  |  +---------------------------------------------------+   |   |",
        "|  |  | Steel Base + Epoxy Granite Fill (vibration damping)|   |   |",
        "|  |  +---------------------------------------------------+   |   |",
        "|  +-----------------------------------------------------------+   |",
        "|                                                                   |",
        "|  CONTROL                          COOLANT / EXTRACTION            |",
        "|  +-------------------+            +----------------------+        |",
        "|  | GRBL Controller   |            | Mist Coolant (Al)    |        |",
        "|  | + VFD for Spindle |            | Air Blast (wood)     |        |",
        "|  | + Limit Switches  |            | Vacuum Port (chips)  |        |",
        "|  +-------------------+            +----------------------+        |",
        "+-------------------------------------------------------------------+"
      ].join("\n"),
      summary: "Steel and aluminum hybrid frame for rigidity, ball screw drives on all axes, 1.5kW water-cooled spindle, GRBL-based controller, and an enclosed working area with chip collection. The steel base with epoxy granite fill provides the vibration damping essential for achieving the target accuracy in aluminum, while ball screws on all three axes eliminate the backlash that would make the accuracy target impossible with lead screws. The full enclosure with polycarbonate panels contains chips and coolant mist while allowing visual monitoring of the cutting process.",
      components: [
        {
          title: "Frame: Welded Steel Base + Aluminum Gantry, Epoxy Granite Fill",
          detail: "The base is welded steel for maximum rigidity and mass, with cavities filled with epoxy granite for vibration damping. The gantry plates are aluminum for reduced moving mass, which allows higher acceleration without losing steps. This hybrid approach optimizes stiffness where it matters most (base) and weight where it matters most (moving gantry)."
        },
        {
          title: "Linear Motion: Supported Linear Rails (SBR20)",
          detail: "SBR20 supported rails on all axes provide rigid guidance with minimal deflection under cutting forces. Supported rails are significantly stiffer than unsupported round rods because the support rail prevents bending over the span, which is critical when milling aluminum where cutting forces can reach 50-100N."
        },
        {
          title: "Drive System: 1605 Ball Screws on X/Y/Z",
          detail: "1605 ball screws (16mm diameter, 5mm pitch) eliminate backlash that would otherwise make the 0.05mm accuracy target impossible. The ball recirculation mechanism provides smooth, low-friction motion with zero play, and the 5mm pitch gives a good balance between speed and resolution with standard stepper motors."
        },
        {
          title: "Stepper Motors: NEMA 23 (2.8A, 1.9Nm)",
          detail: "NEMA 23 steppers provide sufficient torque for the cutting forces encountered in aluminum milling with adequate holding torque to resist tool deflection. The 1.9Nm torque rating ensures the motors do not stall during heavy cuts, and optional closed-loop encoders can be added to detect and recover from any missed steps."
        },
        {
          title: "Spindle: 1.5kW Water-Cooled ER11, 24000 RPM",
          detail: "A 1.5kW spindle provides enough power for reasonable material removal rates in 6061 aluminum with small-diameter end mills. Water cooling keeps the spindle at a consistent temperature during long cuts, preventing thermal expansion that would degrade accuracy. The ER11 collet accepts tooling up to 7mm shank diameter."
        },
        {
          title: "Controller: GRBL on Arduino or Dedicated CNC Board",
          detail: "GRBL is free, well-supported open-source firmware that handles 3-axis motion control with acceleration planning. It accepts standard G-code from any CAM software, making the machine compatible with the entire ecosystem of CNC toolpath generators."
        },
        {
          title: "VFD (Variable Frequency Drive)",
          detail: "Controls spindle speed from 0 to 24000 RPM with soft-start capability that prevents the inrush current spike of direct-on-line starting. The VFD also enables dynamic speed control during operation, which is useful for different materials and tool diameters."
        },
        {
          title: "Limit Switches: Inductive Proximity Sensors",
          detail: "Inductive proximity sensors for homing and hard limits on all axes provide non-contact position detection that is immune to chip contamination. Unlike mechanical microswitches, they have no moving parts to wear out or get jammed by metal chips."
        },
        {
          title: "Enclosure: Aluminum Frame + Polycarbonate Panels",
          detail: "A fully sealed enclosure with clear polycarbonate panels contains chips and coolant mist while allowing the operator to monitor the cut visually. The enclosure is essential for safety when milling aluminum, where chips are sharp and hot, and for mist coolant containment."
        },
        {
          title: "Coolant: Mist System for Aluminum, Air Blast for Wood",
          detail: "A mist coolant system sprays a fine oil-air mixture on the cutting zone during aluminum milling, improving surface finish and extending tool life. For wood and plastic, an air blast clears chips from the cut zone without introducing moisture. A vacuum port connects to a shop vac for chip extraction."
        },
        {
          title: "Dust/Chip Collection: Vacuum Port",
          detail: "A vacuum port integrated into the enclosure connects to a standard shop vacuum for continuous chip extraction during cutting. This is essential for wood cutting where fine dust is a health and fire hazard, and helpful for aluminum where chip piles can interfere with the cut."
        }
      ],
      keyDecisions: [
        {
          title: "Ball screws over lead screws for accuracy",
          detail: "Ball screws have zero backlash and higher efficiency (90% vs. 40% for lead screws), both of which are essential for the 0.05mm accuracy target. Lead screws have inherent backlash from thread clearance that would require software compensation, which is less reliable than the mechanical precision of ball recirculation."
        },
        {
          title: "Water-cooled spindle over air-cooled",
          detail: "Water-cooled spindles run significantly quieter and maintain a constant operating temperature, which prevents thermal growth of the spindle shaft during long cuts. Air-cooled spindles blow hot air onto the workpiece and into the enclosure, and their temperature fluctuations can cause dimensional drift of several hundredths of a millimeter."
        },
        {
          title: "Supported rails over unsupported round rods",
          detail: "Supported linear rails (SBR20) prevent deflection under cutting forces because the rail is continuously supported along its length. Unsupported round rods sag under their own weight and deflect under cutting forces, which directly translates to positional error at the tool tip."
        },
        {
          title: "Steel base for rigidity and vibration damping",
          detail: "Steel is approximately 3 times stiffer than aluminum per unit cost and its higher mass dampens vibration during cutting. Aluminum extrusion frames are popular for lighter CNC machines but lack the rigidity needed for consistent aluminum milling, where chatter degrades both accuracy and surface finish."
        },
        {
          title: "GRBL as controller software",
          detail: "GRBL is free, open-source, and has a large community providing support and documentation. It handles 3-axis motion planning well and accepts standard G-code, though it has limitations with 4+ axes that are not relevant for this 3-axis design."
        }
      ],
      tradeoffs: [
        {
          title: "Steel frame weight vs. rigidity",
          detail: "The steel frame results in a machine weighing 50+ kg, making it difficult to move and requiring a sturdy workbench. However, this mass is beneficial for vibration damping, and for a workshop machine that will not be moved frequently, the rigidity benefits far outweigh the portability limitations."
        },
        {
          title: "Ball screws cost vs. lead screws",
          detail: "Ball screws cost 3-4 times more than lead screws for the same length, adding approximately $150-200 to the total build. However, they are necessary for the 0.05mm accuracy target, and their higher efficiency means smaller stepper motors can be used, partially offsetting the cost."
        },
        {
          title: "Water-cooled spindle complexity vs. thermal performance",
          detail: "A water-cooled spindle requires a pump, reservoir, radiator, and tubing that add complexity and potential leak points. However, the thermal stability and noise reduction are significant benefits for a machine that may run for hours during prototyping sessions."
        },
        {
          title: "Closed-loop steppers vs. open-loop",
          detail: "NEMA 23 closed-loop steppers with encoders add approximately $50 per axis but detect and recover from missed steps, which can ruin an expensive workpiece. Open-loop steppers are cheaper and simpler but provide no feedback if a step is missed during a heavy cut."
        },
        {
          title: "Full enclosure vs. open-frame accessibility",
          detail: "A full enclosure adds cost, reduces accessibility for workpiece setup, and limits visibility compared to an open-frame design. However, it is essential for safety when milling aluminum (hot sharp chips) and for containing mist coolant that would otherwise coat the entire workshop."
        },
        {
          title: "Mist coolant vs. dry cutting",
          detail: "Mist coolant gives better surface finish and longer tool life in aluminum but creates a mess that requires good enclosure sealing and periodic cleanup. Dry cutting with air blast is cleaner but limits depth of cut and feed rate, increasing machining time for aluminum parts."
        }
      ]
    }
  },
  {
    id: "ged-10",
    domain: "engineering",
    difficulty: "medium",
    title: "Electric Skateboard",
    description: "Design a battery-powered electric skateboard with regenerative braking, wireless remote, and a range suitable for commuting.",
    constraints: [
      "Range: 20+ km on a single charge",
      "Top speed: 35 km/h",
      "Hill climbing: handle 15% grade",
      "Weight: < 8 kg total",
      "Ride time to full charge: < 2 hours"
    ],
    hints: [
      "What motor configuration gives the best balance of power and efficiency?",
      "How do you size the battery for range vs. weight?",
      "How do you handle braking safely on hills?"
    ],
    referenceSolution: {
      diagram: [
        "+-------------------------------------------------------------------+",
        "|                    ELECTRIC SKATEBOARD                             |",
        "+-------------------------------------------------------------------+",
        "|                                                                   |",
        "|  TOP VIEW                                                         |",
        "|  +-----------------------------------------------------------+   |",
        "|  |  Maple/Bamboo Composite Deck (38\\\")                       |   |",
        "|  |                                                           |   |",
        "|  |  +--- Caliber-style RKP Trucks ---+                      |   |",
        "|  |  |     (front, no motor)           |                      |   |",
        "|  |  +---+---------------------------+-+                      |   |",
        "|  |      |                           |                        |   |",
        "|  |  +---v---------------------------v---+                    |   |",
        "|  |  | 10S3P Battery Pack (Samsung 30Q)  |                    |   |",
        "|  |  | 36V, 9Ah, ~324Wh                  |                    |   |",
        "|  |  | + 10S 30A BMS                     |                    |   |",
        "|  |  | ABS Enclosure under deck          |                    |   |",
        "|  |  +---+---------------------------+---+                    |   |",
        "|  |      |                           |                        |   |",
        "|  |  +---v---------------------------v---+                    |   |",
        "|  |  | Dual VESC 6.0 ESC (FOC mode)      |                    |   |",
        "|  |  | - Regenerative Braking             |                    |   |",
        "|  |  | - Current Limiting                 |                    |   |",
        "|  |  +---+---------------------------+---+                    |   |",
        "|  |      |                           |                        |   |",
        "|  |  +---v-----------+   +-----------v---+                    |   |",
        "|  |  | Motor 1       |   | Motor 2       |                    |   |",
        "|  |  | 6354 190KV    |   | 6354 190KV    |                    |   |",
        "|  |  | BLDC (belt)   |   | BLDC (belt)   |                    |   |",
        "|  |  +---+-----------+   +--------+------+                    |   |",
        "|  |  +---v-----------+   +--------v------+                    |   |",
        "|  |  | 83mm 78A      |   | 83mm 78A      |  Rear Truck       |   |",
        "|  |  | Wheels        |   | Wheels         |  + Belt Drive     |   |",
        "|  |  +--------------+   +----------------+                    |   |",
        "|  +-----------------------------------------------------------+   |",
        "|                                                                   |",
        "|  BT Remote <----Bluetooth----> VESC                              |",
        "|  (Thumb-wheel throttle + brake, 3 speed modes)                   |",
        "|                                                                   |",
        "|  Charger: 42V 2A, barrel jack, ~2hr full charge                  |",
        "+-------------------------------------------------------------------+"
      ].join("\n"),
      summary: "Hub motor or belt-drive BLDC on rear truck, 10S3P 18650 battery pack, VESC-based ESC with FOC control, and a Bluetooth remote with throttle and brake. The VESC running in Field Oriented Control mode delivers smooth, quiet, and efficient motor drive with built-in regenerative braking that recovers 5-10% of range on routes with elevation changes. The 10S3P Samsung 30Q battery pack provides 324Wh of energy at approximately 1.4kg, striking the optimal balance between the 20km range requirement and the 8kg total weight budget.",
      components: [
        {
          title: "Deck: Maple/Bamboo Composite, 38 inches",
          detail: "A stiff composite deck provides efficient power transfer from the motors to the rider while a slight flex absorbs road vibrations for comfort. The 38-inch length provides a stable stance at speed while remaining portable enough for carrying indoors."
        },
        {
          title: "Motors: 2x 6354 190KV BLDC (Belt Drive)",
          detail: "Dual 6354 (63mm diameter, 54mm length) brushless motors provide approximately 3kW combined peak power for hill climbing. The 190KV rating gives a good balance between top speed and low-end torque at 36V, and the dual motor configuration provides redundancy and even power delivery to both wheels."
        },
        {
          title: "ESC: Dual VESC 6.0 with FOC",
          detail: "The VESC (Vedder Electronic Speed Controller) is an open-source motor controller that supports Field Oriented Control for smooth, efficient, and quiet operation. FOC drives the motor at optimal commutation timing across all speeds, improving efficiency by 5-10% over trapezoidal BLDC mode and eliminating the jerky startup feel."
        },
        {
          title: "Battery: 10S3P Samsung 30Q (36V, 9Ah, ~324Wh)",
          detail: "Ten cells in series provide 36V nominal (42V fully charged), and three cells in parallel provide 9Ah capacity and 45A continuous discharge capability. The Samsung 30Q is chosen for its 15A continuous rating per cell, high energy density (3000mAh per cell), and proven reliability in the e-skate community."
        },
        {
          title: "BMS: 10S 30A with Cell Balancing",
          detail: "The Battery Management System handles cell balancing during charging, over-discharge protection, over-current protection, and short-circuit protection. Cell balancing is critical for longevity because even slight capacity differences between cells will compound over hundreds of charge cycles without active balancing."
        },
        {
          title: "Enclosure: ABS Vacuum-Formed",
          detail: "A vacuum-formed ABS enclosure bolted under the deck protects the battery and ESC from road spray, debris, and minor impacts. The enclosure is weather-resistant but not waterproof, since riding in heavy rain is unsafe regardless and full waterproofing would add weight and cost."
        },
        {
          title: "Remote: Bluetooth Thumb-Wheel with 3 Speed Modes",
          detail: "A wireless Bluetooth remote with a thumb-wheel provides proportional throttle and brake control. Three speed modes (beginner, eco, performance) limit the maximum speed and acceleration, making the board accessible to new riders while still offering full power for experienced commuters."
        },
        {
          title: "Trucks: Caliber-Style Reverse Kingpin",
          detail: "Reverse kingpin trucks provide greater stability at high speed compared to traditional kingpin trucks. The wider hanger accommodates the belt drive pulleys, and the reverse kingpin geometry makes the board more predictable during speed wobbles."
        },
        {
          title: "Wheels: 83mm 78A Urethane",
          detail: "83mm diameter wheels roll over cracks and small debris more easily than smaller wheels, improving ride comfort on rough pavement. The 78A durometer provides good grip on pavement while being hard enough for low rolling resistance and reasonable range."
        },
        {
          title: "Charger: 42V 2A Barrel Jack",
          detail: "A 42V 2A charger fills the 324Wh battery in approximately 2 hours, meeting the fast-charge requirement. The charger is a standard external brick, keeping it off the board to reduce weight and allowing it to be left at home or office."
        }
      ],
      keyDecisions: [
        {
          title: "10S3P battery configuration for range and weight balance",
          detail: "The 10S3P configuration gives 36V nominal with 324Wh of energy at approximately 1.4kg for the cells alone. This is the sweet spot for the 20km range target within the 8kg weight budget, since a 10S4P would add 500g and 30% more range but push the total weight close to the limit."
        },
        {
          title: "VESC with FOC for motor efficiency and smoothness",
          detail: "Field Oriented Control drives each motor phase with sinusoidal current, which is quieter, smoother, and more efficient than trapezoidal BLDC commutation. The VESC platform also provides highly configurable current limits, speed limits, and regenerative braking parameters that can be tuned via a phone app."
        },
        {
          title: "Dual motors for redundancy and hill performance",
          detail: "Two motors provide redundancy (if one fails, the rider can still limp home on the other), better traction on wet surfaces, and sufficient torque for the 15% grade requirement. Both motors regenerative-brake simultaneously, providing even deceleration and better braking force than a single motor."
        },
        {
          title: "Samsung 30Q cells for high discharge capability",
          detail: "Each Samsung 30Q cell supports 15A continuous discharge, giving 45A for the 3P pack. This handles the peak current demands during hill climbing and acceleration, where momentary draws can reach 40A. Lower-rated cells would sag under load, reducing performance and accelerating degradation."
        },
        {
          title: "Regenerative braking for range recovery and control",
          detail: "Regenerative braking converts kinetic energy back to electrical energy stored in the battery, recovering 5-10% of range on routes with elevation changes. It also provides smooth, controllable electronic braking that is more predictable than mechanical brakes at speed."
        }
      ],
      tradeoffs: [
        {
          title: "Belt drive vs. hub motors",
          detail: "Belt drive provides more torque and allows swapping standard skateboard wheels, but requires periodic belt replacement and creates more noise. Hub motors are zero-maintenance and silent but offer less torque, produce more heat in the stator, and lock the rider into specific wheel sizes."
        },
        {
          title: "Bigger battery for range vs. weight penalty",
          detail: "A 10S4P configuration would add approximately 500g and extend range by 30%, which is attractive for longer commutes. However, the additional weight pushes toward the 8kg limit and makes the board noticeably heavier to carry, which matters for last-mile commuters who carry the board on transit."
        },
        {
          title: "Higher KV motors for speed vs. lower KV for torque",
          detail: "Higher KV motors spin faster per volt, giving higher top speed but less torque at low RPM for hill climbing. Lower KV motors provide better hill performance but limit top speed. The 190KV rating is a compromise that achieves 35 km/h top speed while still handling 15% grades with dual motors."
        },
        {
          title: "Stiff deck for efficiency vs. flex deck for comfort",
          detail: "A stiff deck transmits motor power more efficiently and feels more stable at high speed, but transfers every road imperfection to the rider. A flex deck absorbs vibrations for a more comfortable ride but wastes some motor energy in deck flexion and can feel unstable at top speed."
        },
        {
          title: "Regenerative braking limitations near full charge",
          detail: "Regenerative braking pushes current back into the battery, which can overcharge the cells if the battery is already near full. The VESC can be configured to limit regenerative braking when the battery is above 95% state of charge, falling back to reduced braking power. Riders must be aware that braking feel may change at the start of a ride with a full battery."
        }
      ]
    }
  }
];
