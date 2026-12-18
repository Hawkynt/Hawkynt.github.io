;(function(global) {
  'use strict';

  const CATEGORIES = [
    { id: 'core', label: 'Core & UML' },
    { id: 'architecture', label: 'Architecture & Systems' },
    { id: 'planning', label: 'Planning & Structure' },
    { id: 'charts', label: 'Charts & Strategy' },
    { id: 'grammars', label: 'Grammars & Data' }
  ];

  const DIAGRAMS = [
    // =========================================================================
    // 1. Core & UML (7)
    // =========================================================================
    {
      id: 'flowchart',
      group: 'core',
      label: 'Flowchart',
      title: 'Flowchart',
      icon: '\uD83D\uDD00',
      template: '```mermaid\nflowchart TD\n  A([Start]) --> B{Valid input?}\n  B -->|Yes| C[Process Data]\n  B -->|No| D[Show Error]\n  C --> E[(Save DB)]\n  D --> A\n```',
      tools: [
        { label: 'Rect', icon: '\u25AD', title: 'Rectangle Node', snippet: '  N1[Process Step]\n' },
        { label: 'Round', icon: '\u25EF', title: 'Rounded Node', snippet: '  N2(Rounded Step)\n' },
        { label: 'Decision', icon: '\u25C7', title: 'Decision Diamond', snippet: '  D{Condition?}\n' },
        { label: 'Stadium', icon: '\u2B2D', title: 'Stadium Terminal', snippet: '  S([Start / End])\n' },
        { label: 'Database', icon: '\uD83D\uDDC4', title: 'Database Cylinder', snippet: '  DB[(Database)]\n' },
        { label: 'Hexagon', icon: '\u2B21', title: 'Hexagon Prepare', snippet: '  H{{Prepare}}\n' },
        { label: 'Arrow', icon: '\u2192', title: 'Labeled Arrow', snippet: '  A -->|label| B\n' },
        { label: 'Subgraph', icon: '\uD83D\uDCE6', title: 'Subgraph Block', snippet: '  subgraph Group1 [Group]\n    X[Step 1] --> Y[Step 2]\n  end\n' }
      ]
    },
    {
      id: 'swimlane',
      group: 'core',
      label: 'Swimlane',
      title: 'Swimlane Diagram',
      icon: '\uD83C\uDFCA',
      template: '```mermaid\nswimlane LR\n  subgraph Customer\n    request[Request service]\n    receive[Receive update]\n  end\n  subgraph Support\n    triage[Triage request]\n    answer[Send answer]\n  end\n  subgraph Engineering\n    investigate[Investigate issue]\n    fix[Prepare fix]\n  end\n  request --> triage\n  triage -->|Known issue| answer\n  triage -->|Needs fix| investigate\n  investigate --> fix --> answer\n  answer --> receive\n```',
      tools: [
        { label: 'Lane', icon: '\uD83C\uDFCA', title: 'Add Swimlane Subgraph', snippet: '  subgraph NewLane\n    step1[Lane Step]\n  end\n' },
        { label: 'Step', icon: '\u25AD', title: 'Lane Step Node', snippet: '    task[Process Task]\n' },
        { label: 'Decision', icon: '\u25C7', title: 'Decision Node', snippet: '    check{Approved?}\n' },
        { label: 'Handoff', icon: '\u2192', title: 'Cross-Lane Arrow', snippet: '  stepA --> stepB\n' },
        { label: 'Labeled', icon: '\uD83C\uDFF7', title: 'Labeled Handoff', snippet: '  stepA -->|handoff| stepB\n' }
      ]
    },
    {
      id: 'agentflow',
      group: 'core',
      label: 'Agentflow',
      title: 'Agentflow Diagram',
      icon: '\uD83E\uDD16',
      template: '```mermaid\nagentflow TB\n  global\n    guide["Style guide"]@{ shape: refdoc }\n  end\n  flow reviewer["Review Agent"]\n    changes["Gather diff"]@{ shape: input }\n    lint["run_linter"]@{ shape: tool }\n    ok["Tests pass?"]@{ shape: decision }\n    ship["Ship release"]@{ shape: action }\n    fix["Fix issue"]@{ shape: task }\n    changes --> lint --> ok\n    ok -- yes --> ship\n    ok -- no --> fix\n    fix --x ok\n    fix -.- guide\n  end\n```',
      tools: [
        { label: 'Agent Flow', icon: '\uD83E\uDD16', title: 'Agent Flow Container', snippet: '  flow agent["Agent Name"]\n    step["Work"]@{ shape: task }\n  end\n' },
        { label: 'Input', icon: '\u25B6', title: 'Input Node', snippet: '    in1["Input Data"]@{ shape: input }\n' },
        { label: 'Task', icon: '\u25AD', title: 'Task Node', snippet: '    t1["Run Step"]@{ shape: task }\n' },
        { label: 'Tool', icon: '\uD83D\uDD27', title: 'Tool Call Node', snippet: '    tool1["call_tool"]@{ shape: tool }\n' },
        { label: 'Decision', icon: '\u25C7', title: 'Decision Node', snippet: '    chk["Valid?"]@{ shape: decision }\n' },
        { label: 'Action', icon: '\u26A1', title: 'Action Node', snippet: '    act["Execute"]@{ shape: action }\n' },
        { label: 'RefDoc', icon: '\uD83D\uDCC4', title: 'Reference Doc Node', snippet: '    doc["Policy Doc"]@{ shape: refdoc }\n' },
        { label: 'Fail --x', icon: '\u2716', title: 'Failure / Retry Path', snippet: '    fix --x check\n' }
      ]
    },
    {
      id: 'zenuml',
      group: 'core',
      label: 'ZenUML',
      title: 'ZenUML Sequence',
      icon: '\uD83D\uDCAC',
      template: '```mermaid\nzenuml\n  title Order Checkout\n  @Actor Customer\n  @Boundary WebApp\n  @Database OrdersDB\n  Customer->WebApp: Submit order\n  WebApp->OrdersDB: Save order\n  OrdersDB->WebApp: Order ID\n  WebApp->Customer: Confirmation\n```',
      tools: [
        { label: '@Actor', icon: '\uD83D\uDC64', title: 'Annotate Actor', snippet: '  @Actor User\n' },
        { label: '@Database', icon: '\uD83D\uDDC4', title: 'Annotate Database', snippet: '  @Database StoreDB\n' },
        { label: '@Boundary', icon: '\u25A2', title: 'Annotate Boundary', snippet: '  @Boundary Gateway\n' },
        { label: 'Call ->', icon: '\u2192', title: 'Message Call', snippet: '  Client->Server: request()\n' },
        { label: 'If Block', icon: '\uD83D\uDD00', title: 'Conditional Block', snippet: '  if (valid) {\n    Server->DB: save()\n  }\n' }
      ]
    },
    {
      id: 'sequence',
      group: 'core',
      label: 'Sequence',
      title: 'Sequence Diagram',
      icon: '\uD83D\uDD01',
      template: '```mermaid\nsequenceDiagram\n  actor User\n  participant App\n  participant API\n  User->>App: Submit request\n  App->>API: POST /items\n  API-->>App: 201 Created\n  Note over App,API: Cached 60s\n  App-->>User: Success\n```',
      tools: [
        { label: 'Actor', icon: '\uD83D\uDC64', title: 'Add Actor', snippet: '  actor User as End User\n' },
        { label: 'Participant', icon: '\u25A2', title: 'Add Participant', snippet: '  participant Service as API Service\n' },
        { label: 'Sync ->>', icon: '\u2192', title: 'Sync Message', snippet: '  Alice->>Bob: Request\n' },
        { label: 'Reply -->>', icon: '\u21E2', title: 'Dashed Reply', snippet: '  Bob-->>Alice: Response\n' },
        { label: 'Note', icon: '\uD83D\uDCDD', title: 'Note Banner', snippet: '  Note over Alice,Bob: Important note\n' },
        { label: 'Alt/Else', icon: '\uD83D\uDD00', title: 'Alternative Branch', snippet: '  alt Success\n    Bob-->>Alice: 200 OK\n  else Error\n    Bob-->>Alice: 500 Fail\n  end\n' },
        { label: 'Loop', icon: '\uD83D\uDD04', title: 'Loop Block', snippet: '  loop Every minute\n    Alice->>Bob: Heartbeat\n  end\n' },
        { label: 'Opt', icon: '\u2753', title: 'Optional Block', snippet: '  opt If cached\n    App-->>User: Return cache\n  end\n' }
      ]
    },
    {
      id: 'class',
      group: 'core',
      label: 'Class',
      title: 'Class Diagram',
      icon: '\uD83E\uDDE9',
      template: '```mermaid\nclassDiagram\n  class Document {\n    +String title\n    +String flavor\n    +render() String\n  }\n  class MarkdownDoc {\n    +parse()\n  }\n  Document <|-- MarkdownDoc : extends\n```',
      tools: [
        { label: 'Class', icon: '\u25A3', title: 'Class Definition', snippet: '  class MyClass {\n    +String id\n    +run() void\n  }\n' },
        { label: 'Field', icon: '+', title: 'Public Field', snippet: '    +String propertyName\n' },
        { label: 'Method', icon: 'f()', title: 'Public Method', snippet: '    +execute(arg) Boolean\n' },
        { label: 'Inherit', icon: '\u25B3', title: 'Inheritance <|--', snippet: '  Base <|-- Derived\n' },
        { label: 'Compose', icon: '\u25C6', title: 'Composition *--', snippet: '  Parent *-- Child\n' },
        { label: 'Aggregate', icon: '\u25C7', title: 'Aggregation o--', snippet: '  Group o-- Member\n' },
        { label: 'Realize', icon: '\u21E2', title: 'Implements <|..', snippet: '  Interface <|.. Impl\n' },
        { label: 'Assoc', icon: '\u2192', title: 'Association -->', snippet: '  A --> B : uses\n' }
      ]
    },
    {
      id: 'state',
      group: 'core',
      label: 'State',
      title: 'State Diagram',
      icon: '\uD83D\uDD18',
      template: '```mermaid\nstateDiagram-v2\n  [*] --> Draft\n  Draft --> Review : submit\n  Review --> Published : approve\n  Review --> Draft : revise\n  Published --> [*]\n```',
      tools: [
        { label: 'Start', icon: '\u25CF', title: 'Start Transition', snippet: '  [*] --> InitialState\n' },
        { label: 'End', icon: '\u25C9', title: 'End Transition', snippet: '  FinalState --> [*]\n' },
        { label: 'Transition', icon: '\u2192', title: 'Labeled Transition', snippet: '  StateA --> StateB : event\n' },
        { label: 'Alias', icon: '\uD83C\uDFF7', title: 'Named State Alias', snippet: '  state "Long Display Name" as S1\n' },
        { label: 'Description', icon: '\uD83D\uDCDD', title: 'State Description', snippet: '  StateA : Handles incoming work\n' },
        { label: 'Composite', icon: '\uD83D\uDCE6', title: 'Composite State', snippet: '  state Active {\n    [*] --> Running\n    Running --> Paused\n  }\n' }
      ]
    },
    {
      id: 'er',
      group: 'core',
      label: 'ER Diagram',
      title: 'Entity Relationship Diagram',
      icon: '\uD83D\uDDC2\uFE0F',
      template: '```mermaid\nerDiagram\n  USER ||--o{ DOCUMENT : owns\n  DOCUMENT ||--|{ REVISION : has\n  USER {\n    int id PK\n    string name\n  }\n  DOCUMENT {\n    int id PK\n    string title\n  }\n```',
      tools: [
        { label: 'Entity', icon: '\u25A4', title: 'Entity Block', snippet: '  ENTITY {\n    int id PK\n    string name\n  }\n' },
        { label: 'PK Field', icon: '\uD83D\uDD11', title: 'Primary Key Attribute', snippet: '    int id PK\n' },
        { label: 'FK Field', icon: '\uD83D\uDD17', title: 'Foreign Key Attribute', snippet: '    int parent_id FK\n' },
        { label: '1 to Many', icon: '1:N', title: 'One-to-Many ||--o{', snippet: '  PARENT ||--o{ CHILD : contains\n' },
        { label: '1 to 1', icon: '1:1', title: 'One-to-One ||--||', snippet: '  USER ||--|| PROFILE : has\n' },
        { label: 'Many:Many', icon: 'M:N', title: 'Many-to-Many }o--o{', snippet: '  STUDENT }o--o{ COURSE : enrolls\n' }
      ]
    },
    {
      id: 'usecase',
      group: 'core',
      label: 'Use Case',
      title: 'Use Case Diagram',
      icon: '\uD83D\uDC65',
      template: '```mermaid\nusecase-beta\n  actor User("User")\n  actor Admin("Administrator")\n  Login("Log in")\n  ViewProfile("View profile")\n  ManageUsers("Manage users")\n  User --> Login\n  User --> ViewProfile\n  Admin --> ManageUsers\n```',
      tools: [
        { label: 'Actor', icon: '\uD83D\uDC64', title: 'Add Actor', snippet: '  actor Customer("Customer")\n' },
        { label: 'Use Case', icon: '\u2B2D', title: 'Add Use Case Oval', snippet: '  Checkout("Place Order")\n' },
        { label: 'Link -->', icon: '\u2192', title: 'Actor Association', snippet: '  Customer --> Checkout\n' },
        { label: 'Include', icon: '\u21E2', title: 'Include Relation', snippet: '  Checkout -.->|include| Auth\n' },
        { label: 'Extend', icon: '\u21E0', title: 'Extend Relation', snippet: '  Promo -.->|extend| Checkout\n' }
      ]
    },
    {
      id: 'requirement',
      group: 'core',
      label: 'Requirement',
      title: 'Requirement Diagram',
      icon: '\uD83D\uDCCB',
      template: '```mermaid\nrequirementDiagram\n  requirement rider_safety {\n    id: 1\n    text: System responds safely under load.\n    risk: high\n    verifymethod: test\n  }\n  element brake_ctrl {\n    type: module\n  }\n  brake_ctrl - satisfies -> rider_safety\n```',
      tools: [
        { label: 'Requirement', icon: '\uD83D\uDCCC', title: 'Requirement Block', snippet: '  requirement req_1 {\n    id: 1.1\n    text: Must complete within 100ms.\n    risk: medium\n    verifymethod: test\n  }\n' },
        { label: 'Functional', icon: '\u2699', title: 'Functional Requirement', snippet: '  functionalRequirement func_1 {\n    id: 2.1\n    text: Validate input fields.\n    risk: low\n    verifymethod: inspection\n  }\n' },
        { label: 'Element', icon: '\u25A2', title: 'Design Element', snippet: '  element auth_service {\n    type: service\n  }\n' },
        { label: 'Satisfies', icon: '\u2713', title: 'Satisfies Link', snippet: '  auth_service - satisfies -> req_1\n' },
        { label: 'Verifies', icon: '\uD83D\uDD0D', title: 'Verifies Link', snippet: '  test_suite - verifies -> req_1\n' },
        { label: 'Derives', icon: '\u2192', title: 'Derives Link', snippet: '  func_1 - derives -> req_1\n' }
      ]
    },

    // =========================================================================
    // 2. Architecture & Systems (6)
    // =========================================================================
    {
      id: 'c4',
      group: 'architecture',
      label: 'C4 Model',
      title: 'C4 Diagram',
      icon: '\uD83C\uDFDB\uFE0F',
      template: '```mermaid\nC4Context\n  title Internet Banking System Context\n  Person(customer, "Customer", "Uses online banking")\n  System(banking, "Banking System", "Handles accounts & payments")\n  System_Ext(mail, "E-mail System", "Sends notifications")\n  Rel(customer, banking, "Uses", "HTTPS")\n  Rel(banking, mail, "Sends e-mails")\n```',
      tools: [
        { label: 'Person', icon: '\uD83D\uDC64', title: 'C4 Person', snippet: '  Person(user, "User", "Description")\n' },
        { label: 'System', icon: '\uD83D\uDDA5', title: 'C4 System', snippet: '  System(sys, "Core System", "Main software system")\n' },
        { label: 'Ext System', icon: '\u2601', title: 'External System', snippet: '  System_Ext(ext, "External API", "Third-party service")\n' },
        { label: 'Container', icon: '\uD83D\uDCE6', title: 'C4 Container', snippet: '  Container(web, "Web App", "SPA", "Delivers UI")\n' },
        { label: 'Boundary', icon: '\u25A1', title: 'Enterprise Boundary', snippet: '  Enterprise_Boundary(b0, "Boundary") {\n    System(s1, "Service", "Internal")\n  }\n' },
        { label: 'Rel', icon: '\u2192', title: 'C4 Relationship', snippet: '  Rel(user, sys, "Calls", "HTTPS")\n' }
      ]
    },
    {
      id: 'architecture',
      group: 'architecture',
      label: 'Architecture',
      title: 'Architecture Diagram',
      icon: '\u2601\uFE0F',
      template: '```mermaid\narchitecture-beta\n  group api(cloud)[API Layer]\n  service server(server)[App Server] in api\n  service db(database)[Database] in api\n  service disk(disk)[Object Storage] in api\n  db:L -- R:server\n  disk:T -- B:db\n```',
      tools: [
        { label: 'Group', icon: '\u2601', title: 'Cloud / Network Group', snippet: '  group vpc(cloud)[Cloud VPC]\n' },
        { label: 'Server', icon: '\uD83D\uDDA5', title: 'Server Service', snippet: '  service app(server)[Web Server] in api\n' },
        { label: 'Database', icon: '\uD83D\uDDC4', title: 'Database Service', snippet: '  service db(database)[Primary DB] in api\n' },
        { label: 'Storage', icon: '\uD83D\uDCBE', title: 'Disk Storage', snippet: '  service store(disk)[Storage] in api\n' },
        { label: 'Link L-R', icon: '\u2194', title: 'Horizontal Edge', snippet: '  db:L -- R:server\n' },
        { label: 'Link T-B', icon: '\u2195', title: 'Vertical Edge', snippet: '  disk:T -- B:db\n' }
      ]
    },
    {
      id: 'block',
      group: 'architecture',
      label: 'Block',
      title: 'Block Diagram',
      icon: '\uD83E\uDDF1',
      template: '```mermaid\nblock-beta\n  columns 1\n  block:presentation\n    columns 3\n    user(("User"))\n    r1<["HTTPS"]>(right)\n    ui["Web UI"]\n  end\n  d1<["REST"]>(down)\n  block:backend\n    columns 3\n    api["API Server"]\n    r2<["SQL"]>(right)\n    db[("Database")]\n  end\n```',
      tools: [
        { label: 'Columns', icon: '\u25A6', title: 'Set Column Count', snippet: '  columns 3\n' },
        { label: 'Block', icon: '\uD83D\uDCE6', title: 'Nested Block Group', snippet: '  block:tier\n    columns 2\n    a["Component A"]\n    b["Component B"]\n  end\n' },
        { label: 'Node', icon: '\u25AD', title: 'Block Node', snippet: '  svc["Service"]\n' },
        { label: 'Arrow R', icon: '\u2192', title: 'Right Block Arrow', snippet: '  arr<["flow"]>(right)\n' },
        { label: 'Arrow D', icon: '\u2193', title: 'Down Block Arrow', snippet: '  arr<["call"]>(down)\n' },
        { label: 'Space', icon: '\u2423', title: 'Empty Grid Cell', snippet: '  space\n' }
      ]
    },
    {
      id: 'packet',
      group: 'architecture',
      label: 'Packet',
      title: 'Packet Diagram',
      icon: '\uD83D\uDCE1',
      template: '```mermaid\n---\ntitle: "TCP Packet Header"\n---\npacket\n0-15: "Source Port"\n16-31: "Destination Port"\n32-63: "Sequence Number"\n64-95: "Acknowledgment Number"\n96-99: "Offset"\n100-105: "Reserved"\n106: "URG"\n107: "ACK"\n```',
      tools: [
        { label: '16-bit', icon: '16b', title: '16-Bit Field', snippet: '0-15: "Header Field"\n' },
        { label: '32-bit', icon: '32b', title: '32-Bit Field', snippet: '32-63: "32-Bit Payload"\n' },
        { label: 'Byte', icon: '8b', title: '8-Bit Field', snippet: '0-7: "Byte Field"\n' },
        { label: '1-bit Flag', icon: '1b', title: 'Single Bit Flag', snippet: '106: "FLAG"\n' },
        { label: 'Title', icon: '\uD83C\uDFF7', title: 'Packet Title Frontmatter', snippet: '---\ntitle: "Protocol Header"\n---\n' }
      ]
    },
    {
      id: 'eventmodeling',
      group: 'architecture',
      label: 'Event Model',
      title: 'Event Modeling Diagram',
      icon: '\u26A1',
      template: '```mermaid\neventmodeling\n  tf 01 ui ShopUI\n  tf 02 cmd AddItemToCart\n  tf 03 evt ItemAdded\n  tf 04 rmo CartView ->> 03\n  tf 05 ui CheckoutUI\n  tf 06 cmd PlaceOrder\n  tf 07 evt OrderPlaced\n  tf 08 rmo OrderStatus ->> 07\n```',
      tools: [
        { label: 'UI Screen', icon: '\uD83D\uDDA5', title: 'UI Frame', snippet: '  tf 01 ui ScreenName\n' },
        { label: 'Command', icon: '\uD83D\uDD35', title: 'Command Slice', snippet: '  tf 02 cmd ExecuteAction\n' },
        { label: 'Event', icon: '\uD83D\uDFE0', title: 'Domain Event', snippet: '  tf 03 evt ActionCompleted\n' },
        { label: 'Read Model', icon: '\uD83D\uDFE2', title: 'Read Model Projection', snippet: '  tf 04 rmo SummaryView ->> 03\n' },
        { label: 'Processor', icon: '\u2699', title: 'Automation / Processor', snippet: '  tf 05 pcr BackgroundJob ->> 03\n' }
      ]
    },
    {
      id: 'gitGraph',
      group: 'architecture',
      label: 'Git Graph',
      title: 'Git Graph',
      icon: '\uD83C\uDF3F',
      template: '```mermaid\ngitGraph\n  commit id: "init"\n  branch feature\n  checkout feature\n  commit id: "feat"\n  checkout main\n  merge feature tag: "v1.0"\n```',
      tools: [
        { label: 'Commit', icon: '\u25CF', title: 'Add Commit', snippet: '  commit id: "change"\n' },
        { label: 'Tag', icon: '\uD83C\uDFF7', title: 'Tagged Commit', snippet: '  commit id: "release" tag: "v1.0"\n' },
        { label: 'Branch', icon: '\uD83C\uDF3F', title: 'Create Branch', snippet: '  branch feature\n' },
        { label: 'Checkout', icon: '\u21B3', title: 'Switch Branch', snippet: '  checkout main\n' },
        { label: 'Merge', icon: '\uD83D\uDD00', title: 'Merge Branch', snippet: '  merge feature tag: "v1.1"\n' }
      ]
    },

    // =========================================================================
    // 3. Planning & Structure (7)
    // =========================================================================
    {
      id: 'gantt',
      group: 'planning',
      label: 'Gantt',
      title: 'Gantt Chart',
      icon: '\uD83D\uDCCA',
      template: '```mermaid\ngantt\n  title Project Schedule\n  dateFormat YYYY-MM-DD\n  section Planning\n  Spec & Design :done, d1, 2026-01-01, 4d\n  section Implementation\n  Core Features :active, c1, after d1, 6d\n  Verification  :crit, t1, after c1, 3d\n```',
      tools: [
        { label: 'Section', icon: '\uD83D\uDCC2', title: 'Gantt Section', snippet: '  section Phase Name\n' },
        { label: 'Done', icon: '\u2705', title: 'Completed Task', snippet: '  Completed Task :done, t1, 2026-01-01, 3d\n' },
        { label: 'Active', icon: '\uD83D\uDD35', title: 'Active Task', snippet: '  Active Task :active, t2, after t1, 5d\n' },
        { label: 'Critical', icon: '\uD83D\uDD34', title: 'Critical Task', snippet: '  Critical Path :crit, t3, after t2, 2d\n' },
        { label: 'Milestone', icon: '\u25C6', title: 'Milestone Marker', snippet: '  Release Day :milestone, after t3, 0d\n' }
      ]
    },
    {
      id: 'kanban',
      group: 'planning',
      label: 'Kanban',
      title: 'Kanban Diagram',
      icon: '\uD83D\uDDC3\uFE0F',
      template: '```mermaid\nkanban\n  todo[Todo]\n    docs[Write docs]@{ priority: \'Low\' }\n    tests[Add test cases]\n  inProgress[In Progress]\n    feat[Build renderer]@{ assigned: \'dev\', priority: \'High\' }\n  done[Done]\n    spec[Define requirements]\n```',
      tools: [
        { label: 'Column', icon: '\u25AE', title: 'Kanban Column', snippet: '  review[In Review]\n    item1[Review PR]\n' },
        { label: 'Card', icon: '\u25A2', title: 'Task Card', snippet: '    task1[New task card]\n' },
        { label: 'High Prio', icon: '\uD83D\uDD34', title: 'High Priority Card', snippet: '    urgent[Critical item]@{ priority: \'High\' }\n' },
        { label: 'Assigned', icon: '\uD83D\uDC64', title: 'Assigned Card', snippet: '    work[Assigned task]@{ assigned: \'alice\', priority: \'Low\' }\n' }
      ]
    },
    {
      id: 'timeline',
      group: 'planning',
      label: 'Timeline',
      title: 'Timeline Diagram',
      icon: '\uD83D\uDCC5',
      template: '```mermaid\ntimeline\n  title Release Roadmap\n  Q1 : Core Parser : Ribbon UI\n  Q2 : Markdown Flavors : Alerts\n  Q3 : Mermaid Diagrams : SVG Export\n```',
      tools: [
        { label: 'Title', icon: '\uD83C\uDFF7', title: 'Timeline Title', snippet: '  title Project History\n' },
        { label: 'Section', icon: '\uD83D\uDCC2', title: 'Timeline Section', snippet: '  section Era Name\n' },
        { label: 'Period', icon: '\uD83D\uDCC5', title: 'Period with Events', snippet: '  2026 : Milestone A : Milestone B\n' },
        { label: 'Sub-event', icon: '\u21B3', title: 'Additional Event on Period', snippet: '       : Follow-up Event\n' }
      ]
    },
    {
      id: 'journey',
      group: 'planning',
      label: 'User Journey',
      title: 'User Journey Diagram',
      icon: '\uD83D\uDEB6',
      template: '```mermaid\njourney\n  title My Working Day\n  section Go to work\n    Make tea: 5: Me\n    Commute: 2: Me\n    Start tasks: 4: Me, Team\n  section Wrap up\n    Review progress: 5: Me\n```',
      tools: [
        { label: 'Section', icon: '\uD83D\uDCC2', title: 'Journey Stage', snippet: '  section Stage Name\n' },
        { label: 'Happy (5)', icon: '\uD83D\uDE04', title: 'High Satisfaction Step', snippet: '    Delightful step: 5: User\n' },
        { label: 'Neutral (3)', icon: '\uD83D\uDE10', title: 'Neutral Step', snippet: '    Average step: 3: User\n' },
        { label: 'Pain (1)', icon: '\uD83D\uDE1F', title: 'Pain Point Step', snippet: '    Friction point: 1: User, Support\n' }
      ]
    },
    {
      id: 'mindmap',
      group: 'planning',
      label: 'Mindmap',
      title: 'Mindmap',
      icon: '\uD83C\uDF33',
      template: '```mermaid\nmindmap\n  root((Markdown))\n    Flavors\n      CommonMark\n      GitHub GFM\n      Obsidian\n    Diagrams\n      Flowchart\n      Sequence\n      Gantt\n```',
      tools: [
        { label: 'Root', icon: '\u25CE', title: 'Central Root Node', snippet: '  root((Central Topic))\n' },
        { label: 'Branch', icon: '\uD83C\uDF3F', title: 'Main Branch', snippet: '    Branch Topic\n      Sub-idea 1\n      Sub-idea 2\n' },
        { label: 'Leaf', icon: '\u2022', title: 'Indented Leaf', snippet: '      Leaf detail\n' },
        { label: 'Rounded', icon: '\u25EF', title: 'Rounded Node', snippet: '    (Rounded Idea)\n' }
      ]
    },
    {
      id: 'treeView',
      group: 'planning',
      label: 'TreeView',
      title: 'TreeView',
      icon: '\uD83D\uDCC2',
      template: '```mermaid\ntreeView-beta\n  my-project/\n    src/\n      components/\n        App.js\n        Ribbon.js\n      index.html\n    README.md\n```',
      tools: [
        { label: 'Folder', icon: '\uD83D\uDCC1', title: 'Folder Entry', snippet: '    folder-name/\n      file.js\n' },
        { label: 'File', icon: '\uD83D\uDCC4', title: 'File Entry', snippet: '      index.js\n' },
        { label: 'Subfolder', icon: '\uD83D\uDCC2', title: 'Nested Folder', snippet: '      nested/\n        module.js\n' }
      ]
    },
    {
      id: 'ishikawa',
      group: 'planning',
      label: 'Ishikawa',
      title: 'Ishikawa Diagram',
      icon: '\uD83D\uDC1F',
      template: '```mermaid\nishikawa-beta\n  Blurry Photo\n  Process\n    Out of focus\n    Shutter too slow\n  User\n    Shaky hands\n  Equipment\n    Dirty lens\n    Low light sensor\n  Environment\n    Poor lighting\n```',
      tools: [
        { label: 'Category', icon: '\uD83E\uDDB4', title: 'Cause Category Rib', snippet: '  Materials\n    Low grade input\n' },
        { label: 'Cause', icon: '\u2192', title: 'Primary Cause', snippet: '    Root factor\n' },
        { label: 'Sub-cause', icon: '\u21B3', title: 'Nested Sub-cause', snippet: '      Contributing detail\n' }
      ]
    },

    // =========================================================================
    // 4. Charts & Strategy (9)
    // =========================================================================
    {
      id: 'pie',
      group: 'charts',
      label: 'Pie Chart',
      title: 'Pie Chart',
      icon: '\uD83E\uDD67',
      template: '```mermaid\npie title Document Sections\n  "Prose" : 45\n  "Code Samples" : 25\n  "Tables" : 15\n  "Diagrams" : 15\n```',
      tools: [
        { label: 'Title', icon: '\uD83C\uDFF7', title: 'Pie Title', snippet: '  title Distribution\n' },
        { label: 'Slice', icon: '\uD83E\uDD67', title: 'Add Pie Slice', snippet: '  "Category" : 25\n' }
      ]
    },
    {
      id: 'xychart',
      group: 'charts',
      label: 'XY Chart',
      title: 'XY Chart',
      icon: '\uD83D\uDCC8',
      template: '```mermaid\nxychart-beta\n  title "Monthly Releases"\n  x-axis [Jan, Feb, Mar, Apr, May]\n  y-axis "Count" 0 --> 25\n  bar [8, 12, 16, 14, 22]\n  line [6, 10, 15, 18, 21]\n```',
      tools: [
        { label: 'X-Axis', icon: '\u2194', title: 'X-Axis Categories', snippet: '  x-axis [Q1, Q2, Q3, Q4]\n' },
        { label: 'Y-Axis', icon: '\u2195', title: 'Y-Axis Range', snippet: '  y-axis "Value" 0 --> 100\n' },
        { label: 'Bar', icon: '\uD83D\uDCCA', title: 'Bar Data Series', snippet: '  bar [20, 45, 70, 90]\n' },
        { label: 'Line', icon: '\uD83D\uDCC8', title: 'Line Data Series', snippet: '  line [15, 40, 65, 85]\n' }
      ]
    },
    {
      id: 'radar',
      group: 'charts',
      label: 'Radar',
      title: 'Radar Diagram',
      icon: '\uD83D\uDD78\uFE0F',
      template: '```mermaid\n---\ntitle: "Skill Matrix"\n---\nradar-beta\n  axis m["Math"], s["Science"], e["English"]\n  axis h["History"], g["Design"], a["Code"]\n  curve a["Alice"]{85, 90, 80, 70, 75, 92}\n  curve b["Bob"]{70, 75, 85, 80, 88, 78}\n  max 100\n  min 0\n```',
      tools: [
        { label: 'Axis', icon: '\u2734', title: 'Add Radar Axes', snippet: '  axis a["Speed"], b["Quality"], c["Cost"]\n' },
        { label: 'Curve', icon: '\u25C8', title: 'Add Data Curve', snippet: '  curve s1["Team A"]{80, 70, 90}\n' },
        { label: 'Min/Max', icon: '\u2195', title: 'Scale Bounds', snippet: '  max 100\n  min 0\n' }
      ]
    },
    {
      id: 'sankey',
      group: 'charts',
      label: 'Sankey',
      title: 'Sankey Diagram',
      icon: '\uD83C\uDF0A',
      template: '```mermaid\nsankey-beta\n\nSalary,Budget,3000\nFreelance,Budget,1200\nBudget,Rent,1300\nBudget,Groceries,600\nBudget,Savings,1700\nBudget,Other,600\n```',
      tools: [
        { label: 'Flow Link', icon: '\u2192', title: 'Source,Target,Value Flow', snippet: 'Source,Target,500\n' },
        { label: 'Split Flow', icon: '\uD83D\uDD00', title: 'Branch Two Flows', snippet: 'Hub,BranchA,300\nHub,BranchB,200\n' }
      ]
    },
    {
      id: 'treemap',
      group: 'charts',
      label: 'Treemap',
      title: 'Treemap',
      icon: '\uD83E\uDDF1',
      template: '```mermaid\ntreemap-beta\n"Monthly Budget"\n  "Housing"\n    "Rent": 1400\n    "Utilities": 220\n  "Food"\n    "Groceries": 480\n    "Dining": 180\n  "Savings": 900\n```',
      tools: [
        { label: 'Group', icon: '\uD83D\uDCE6', title: 'Treemap Category Group', snippet: '  "Category"\n    "Item": 250\n' },
        { label: 'Leaf Value', icon: '\u25A3', title: 'Weighted Leaf Tile', snippet: '    "Subitem": 150\n' }
      ]
    },
    {
      id: 'quadrant',
      group: 'charts',
      label: 'Quadrant',
      title: 'Quadrant Chart',
      icon: '\uD83E\uDDED',
      template: '```mermaid\nquadrantChart\n  title Feature Priority\n  x-axis Low Effort --> High Effort\n  y-axis Low Impact --> High Impact\n  quadrant-1 Strategic\n  quadrant-2 Quick Wins\n  quadrant-3 Fill-Ins\n  quadrant-4 Reconsider\n  Flavors: [0.35, 0.82]\n  Mermaid: [0.68, 0.88]\n  Export: [0.25, 0.45]\n```',
      tools: [
        { label: 'Point', icon: '\u25CF', title: 'Plotted Data Point', snippet: '  New Item: [0.55, 0.72]\n' },
        { label: 'X-Axis', icon: '\u2194', title: 'Horizontal Axis', snippet: '  x-axis Low --> High\n' },
        { label: 'Y-Axis', icon: '\u2195', title: 'Vertical Axis', snippet: '  y-axis Low --> High\n' },
        { label: 'Quadrants', icon: '\u229E', title: 'All 4 Quadrant Labels', snippet: '  quadrant-1 Top Right\n  quadrant-2 Top Left\n  quadrant-3 Bottom Left\n  quadrant-4 Bottom Right\n' }
      ]
    },
    {
      id: 'venn',
      group: 'charts',
      label: 'Venn',
      title: 'Venn Diagram',
      icon: '\u25CE',
      template: '```mermaid\nvenn-beta\n  title "Product Sweet Spot"\n  set Desirable\n  set Feasible\n  set Viable\n  union Desirable,Feasible["Prototype"]\n  union Feasible,Viable["Efficient"]\n  union Desirable,Viable["Hard"]\n  union Desirable,Feasible,Viable["Sweet Spot"]\n```',
      tools: [
        { label: 'Set', icon: '\u25CB', title: 'Define Set Circle', snippet: '  set NewSet\n' },
        { label: 'Overlap', icon: '\u2229', title: 'Pairwise Union Label', snippet: '  union SetA,SetB["Overlap"]\n' },
        { label: 'Triple', icon: '\u25CE', title: 'Center Intersection', snippet: '  union SetA,SetB,SetC["Core"]\n' }
      ]
    },
    {
      id: 'wardley',
      group: 'charts',
      label: 'Wardley',
      title: 'Wardley Maps',
      icon: '\uD83D\uDDFA\uFE0F',
      template: '```mermaid\nwardley-beta\ntitle Tea Shop Value Chain\nanchor Business [0.95, 0.63]\ncomponent Cup of Tea [0.79, 0.61]\ncomponent Tea [0.63, 0.81]\ncomponent Hot Water [0.52, 0.80]\ncomponent Kettle [0.43, 0.35]\nBusiness -> Cup of Tea\nCup of Tea -> Tea\nCup of Tea -> Hot Water\nHot Water -> Kettle\n```',
      tools: [
        { label: 'Anchor', icon: '\u2693', title: 'User Need Anchor', snippet: 'anchor Customer [0.95, 0.50]\n' },
        { label: 'Component', icon: '\u25CF', title: 'Value Chain Component', snippet: 'component Service [0.65, 0.55]\n' },
        { label: 'Link ->', icon: '\u2192', title: 'Dependency Edge', snippet: 'Customer -> Service\n' },
        { label: 'Evolve', icon: '\u21E2', title: 'Evolution Arrow', snippet: 'evolve Service 0.82\n' }
      ]
    },
    {
      id: 'cynefin',
      group: 'charts',
      label: 'Cynefin',
      title: 'Cynefin Framework',
      icon: '\uD83C\uDF00',
      template: '```mermaid\ncynefin-beta\n  title Incident Response\n  complex\n    "Investigate root cause"\n    "Run chaos experiment"\n  complicated\n    "Analyze metrics"\n    "Expert review"\n  clear\n    "Follow runbook"\n  chaotic\n    "Stabilize outage"\n```',
      tools: [
        { label: 'Complex', icon: '\uD83C\uDF00', title: 'Complex Domain Item', snippet: '  complex\n    "Probe and sense"\n' },
        { label: 'Complicated', icon: '\u2699', title: 'Complicated Domain Item', snippet: '  complicated\n    "Analyze with experts"\n' },
        { label: 'Clear', icon: '\u2705', title: 'Clear Domain Item', snippet: '  clear\n    "Apply best practice"\n' },
        { label: 'Chaotic', icon: '\uD83D\uDD25', title: 'Chaotic Domain Item', snippet: '  chaotic\n    "Act immediately"\n' },
        { label: 'Confused', icon: '\u2753', title: 'Disorder / Confused Item', snippet: '  disorder\n    "Triage unknown issue"\n' }
      ]
    },

    // =========================================================================
    // 5. Grammars & Data (6)
    // =========================================================================
    {
      id: 'railroad',
      group: 'grammars',
      label: 'Railroad IR',
      title: 'Railroad Diagram (IR)',
      icon: '\uD83D\uDEE4\uFE0F',
      template: '```mermaid\nrailroad-beta\n  title Expression Grammar\n  expr = sequence(nonterminal("term"), zeroOrMore(sequence(choice(terminal("+"), terminal("-")), nonterminal("term")))) ;\n  term = sequence(nonterminal("factor"), optional(terminal("!"))) ;\n```',
      tools: [
        { label: 'Rule', icon: '=', title: 'IR Production Rule', snippet: '  rule = sequence(terminal("a"), nonterminal("b")) ;\n' },
        { label: 'Choice', icon: '|', title: 'IR Choice Branch', snippet: 'choice(terminal("x"), terminal("y"))' },
        { label: 'ZeroOrMore', icon: '*', title: 'IR ZeroOrMore Loop', snippet: 'zeroOrMore(nonterminal("item"))' },
        { label: 'Optional', icon: '?', title: 'IR Optional Bypass', snippet: 'optional(terminal(","))' }
      ]
    },
    {
      id: 'railroad-ebnf',
      group: 'grammars',
      label: 'Railroad EBNF',
      title: 'Railroad Diagram (EBNF)',
      icon: '\uD83D\uDE82',
      template: '```mermaid\nrailroad-ebnf-beta\n  title Expression Grammar\n  expression = term ( "+" term | "-" term )* ;\n  term = factor ( "*" factor | "/" factor )* ;\n  factor = number | "(" expression ")" ;\n```',
      tools: [
        { label: 'Rule', icon: '=', title: 'EBNF Rule', snippet: '  stmt = ident "=" expr ";" ;\n' },
        { label: 'Choice |', icon: '|', title: 'EBNF Alternation', snippet: ' ( "a" | "b" ) ' },
        { label: 'Repeat *', icon: '*', title: 'EBNF Zero-or-More', snippet: ' ( "," item )* ' },
        { label: 'Optional ?', icon: '?', title: 'EBNF Optional', snippet: ' ( ";" )? ' }
      ]
    },
    {
      id: 'railroad-abnf',
      group: 'grammars',
      label: 'Railroad ABNF',
      title: 'Railroad Diagram (ABNF)',
      icon: '\uD83D\uDE83',
      template: '```mermaid\nrailroad-abnf-beta\n  title Email Address\n  address = local-part "@" domain ;\n  local-part = 1*( ALPHA / DIGIT / "." ) ;\n  domain = label *( "." label ) ;\n```',
      tools: [
        { label: 'Rule', icon: '=', title: 'ABNF Rule', snippet: '  token = 1*( ALPHA / DIGIT ) ;\n' },
        { label: 'Alt /', icon: '/', title: 'ABNF Alternation', snippet: ' ( ALPHA / DIGIT ) ' },
        { label: 'Repeat *', icon: '*', title: 'ABNF Repetition', snippet: ' *( "-" label ) ' }
      ]
    },
    {
      id: 'railroad-peg',
      group: 'grammars',
      label: 'Railroad PEG',
      title: 'Railroad Diagram (PEG)',
      icon: '\uD83D\uDE84',
      template: '```mermaid\nrailroad-peg-beta\n  title Calculator Grammar\n  Expression <- Term (("+" / "-") Term)* ;\n  Term <- Factor (("*" / "/") Factor)* ;\n  Factor <- Number / "(" Expression ")" ;\n```',
      tools: [
        { label: 'Rule <-', icon: '\u2190', title: 'PEG Rule', snippet: '  Rule <- First / Second ;\n' },
        { label: 'Choice /', icon: '/', title: 'Ordered Choice', snippet: ' ("+" / "-") ' },
        { label: 'OneOrMore', icon: '+', title: 'One or More', snippet: ' Digit+ ' },
        { label: 'Optional', icon: '?', title: 'Optional Match', snippet: ' Sign? ' }
      ]
    },
    {
      id: 'json',
      group: 'grammars',
      label: 'JSON',
      title: 'JSON Diagram',
      icon: '{}',
      template: '```mermaid\njson\n{\n  "id": "ord_1042",\n  "status": "shipped",\n  "customer": {\n    "name": "Ada Lovelace",\n    "tier": "pro"\n  },\n  "items": [\n    { "sku": "BOOK-01", "qty": 1 },\n    { "sku": "PEN-04", "qty": 2 }\n  ]\n}\n```',
      tools: [
        { label: 'Property', icon: '""', title: 'Key-Value Pair', snippet: '  "key": "value",\n' },
        { label: 'Object', icon: '{}', title: 'Nested Object', snippet: '  "nested": {\n    "a": 1\n  },\n' },
        { label: 'Array', icon: '[]', title: 'Array Property', snippet: '  "list": ["item1", "item2"],\n' }
      ]
    },
    {
      id: 'yaml',
      group: 'grammars',
      label: 'YAML',
      title: 'YAML Diagram',
      icon: '\uD83D\uDCC4',
      template: '```mermaid\nyaml\nservice: web-app\nreplicas: 3\ndatabase:\n  host: db.internal\n  port: 5432\nroutes:\n  - path: /api/health\n    method: GET\n  - path: /api/orders\n    method: POST\n```',
      tools: [
        { label: 'Key: Val', icon: ':', title: 'YAML Scalar Entry', snippet: 'key: value\n' },
        { label: 'Section', icon: '\uD83D\uDCC2', title: 'YAML Mapping Block', snippet: 'section:\n  host: localhost\n  port: 8080\n' },
        { label: 'List Item', icon: '-', title: 'YAML Sequence Item', snippet: '  - name: item\n    enabled: true\n' }
      ]
    }
  ];

  const BY_ID = Object.create(null);
  for (let i = 0; i < DIAGRAMS.length; ++i)
    BY_ID[DIAGRAMS[i].id] = DIAGRAMS[i];

  function getDiagram(id) {
    return BY_ID[id] || DIAGRAMS[0];
  }

  const DIRECTIONAL_TYPES = new Set([
    'flowchart', 'swimlane', 'agentflow', 'state', 'class', 'er', 'json', 'yaml'
  ]);

  const STYLEABLE_TYPES = new Set([
    'flowchart', 'swimlane', 'agentflow', 'state', 'class', 'block', 'packet', 'mindmap', 'json', 'yaml'
  ]);

  const COLOR_PRESETS = [
    { id: 'blue', label: 'Blue', fill: '#dbeafe', stroke: '#2563eb', color: '#1e3a8a' },
    { id: 'green', label: 'Green', fill: '#dcfce7', stroke: '#16a34a', color: '#14532d' },
    { id: 'amber', label: 'Amber', fill: '#fef3c7', stroke: '#d97706', color: '#78350f' },
    { id: 'red', label: 'Red', fill: '#fee2e2', stroke: '#dc2626', color: '#7f1d1d' },
    { id: 'purple', label: 'Purple', fill: '#ede9fe', stroke: '#7c3aed', color: '#4c1d95' },
    { id: 'slate', label: 'Slate', fill: '#e2e8f0', stroke: '#475569', color: '#0f172a' }
  ];

  const api = {
    CATEGORIES,
    DIAGRAMS,
    BY_ID,
    DIRECTIONAL_TYPES,
    STYLEABLE_TYPES,
    COLOR_PRESETS,
    getDiagram
  };

  if (typeof global !== 'undefined') {
    global.SZ = global.SZ || {};
    global.SZ.MermaidCatalog = api;
  }
  if (typeof module !== 'undefined' && module.exports)
    module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
