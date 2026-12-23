# ResolveIT – Cloud-Based IT Help Desk Management System

\<p align="center">
&#x20; \<img src="[https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=25&pause=1000&color=4F7DF3&center=true&vCenter=true&width=750&lines=Welcome+to+ResolveIT;Smart+IT+Service+Desk+Platform;Report.+Track.+Manage.+Resolve](https://readme-typing-svg.demolab.com?font=Fira+Code\&weight=600\&size=25\&pause=1000\&color=4F7DF3\&center=true\&vCenter=true\&width=750\&lines=Welcome+to+ResolveIT;Smart+IT+Service+Desk+Platform;Report.+Track.+Manage.+Resolve)." alt="ResolveIT Banner" />
\</p>

\<p align="center">
&#x20; \*\*A centralized cloud-based IT service management platform that simplifies support operations, automates workflows, and improves the employee support experience.\*\*
\</p>

\<p align="center">
&#x20; \<a href="[https://resolveit-cloud-platform.vercel.app](https://resolveit-cloud-platform.vercel.app)">
&#x20;   \<img src="[https://img.shields.io/badge/Live%20Application-Visit%20ResolveIT-4F7DF3?style=for-the-badge&logo=vercel&logoColor=white](https://img.shields.io/badge/Live%20Application-Visit%20ResolveIT-4F7DF3?style=for-the-badge\&logo=vercel\&logoColor=white)" alt="Live Application" />
&#x20; \</a>
&#x20; \<a href="[https://github.com/praveenchapala/Cloud-Based-IT-HelpDesk-Managament-System](https://github.com/praveenchapala/Cloud-Based-IT-HelpDesk-Managament-System)">
&#x20;   \<img src="[https://img.shields.io/badge/GitHub-Source%20Code-181717?style=for-the-badge&logo=github](https://img.shields.io/badge/GitHub-Source%20Code-181717?style=for-the-badge\&logo=github)" alt="GitHub Repository" />
&#x20; \</a>
\</p>

\<p align="center">
&#x20; \<img src="[https://img.shields.io/badge/Frontend-React-61DAFB?style=flat&logo=react&logoColor=black](https://img.shields.io/badge/Frontend-React-61DAFB?style=flat\&logo=react\&logoColor=black)" />
&#x20; \<img src="[https://img.shields.io/badge/Backend-Node.js-339933?style=flat&logo=nodedotjs&logoColor=white](https://img.shields.io/badge/Backend-Node.js-339933?style=flat\&logo=nodedotjs\&logoColor=white)" />
&#x20; \<img src="[https://img.shields.io/badge/API-Express-000000?style=flat&logo=express](https://img.shields.io/badge/API-Express-000000?style=flat\&logo=express)" />
&#x20; \<img src="[https://img.shields.io/badge/Database-AWS%20DynamoDB-4053D6?style=flat&logo=amazondynamodb](https://img.shields.io/badge/Database-AWS%20DynamoDB-4053D6?style=flat\&logo=amazondynamodb)" />
&#x20; \<img src="[https://img.shields.io/badge/Authentication-JWT-000000?style=flat&logo=jsonwebtokens](https://img.shields.io/badge/Authentication-JWT-000000?style=flat\&logo=jsonwebtokens)" />
&#x20; \<img src="[https://img.shields.io/badge/Deployment-Vercel-000000?style=flat&logo=vercel](https://img.shields.io/badge/Deployment-Vercel-000000?style=flat\&logo=vercel)" />
&#x20; \<img src="[https://img.shields.io/badge/Backend%20Hosting-Render-46E3B7?style=flat&logo=render](https://img.shields.io/badge/Backend%20Hosting-Render-46E3B7?style=flat\&logo=render)" />
\</p>

---

## Table of Contents

- [Project Overview](#-project-overview)
- [Problem Statement](#-problem-statement)
- [Platform Highlights](#-platform-highlights)
- [User Roles](#-user-roles)
- [Core Features](#-core-features)
- [System Architecture](#-system-architecture)
- [Application Workflows](#-application-workflows)
- [Database Design](#-database-design)
- [Security and Access Control](#-security-and-access-control)
- [Technology Stack](#-technology-stack)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
- [Environment Configuration](#-environment-configuration)
- [Testing and Quality](#-testing-and-quality)
- [Deployment](#-deployment)
- [Future Enhancements](#-future-enhancements)
- [Learning Outcomes](#-learning-outcomes)
- [Author](#-author)

---

## Project Overview

**ResolveIT** is a full-stack, cloud-based IT Help Desk Management System designed to centralize IT support operations within an organization.

Employees can report technical problems, monitor ticket progress, schedule IT assistance, explore available services, and interact with an AI-powered support assistant.

Support engineers can manage assigned tickets, monitor service-level commitments, coordinate appointments, and track incident resolution.

Administrators can manage users, monitor support operations, analyze performance, manage service workflows, and coordinate organizational IT support activities.

The platform combines modern frontend development, REST API architecture, cloud database integration, authentication, automation, and operational analytics.

## Problem Statement

Traditional IT support processes frequently face challenges such as:

- Support requests distributed across emails and communication channels.
- Limited visibility into ticket progress.
- Manual assignment of technical issues.
- Difficulty monitoring service-level agreements.
- Lack of centralized employee support history.
- Inefficient coordination between employees and support engineers.
- Limited reporting and operational insights.

ResolveIT addresses these challenges through a centralized service desk that provides structured ticket management, role-based workflows, automated notifications, analytics, and support coordination.

---

## Platform Highlights

| Capability              | Description                                           |
| ----------------------- | ----------------------------------------------------- |
| Ticket Management       | Centralized issue reporting, assignment, and tracking |
| Authentication          | JWT-based authentication and protected routes         |
| User Lifecycle          | Employee and support account administration           |
| Appointment Booking     | Schedule remote and in-person IT assistance           |
| SLA Management          | Monitor deadlines and escalation requirements         |
| Incident Command Center | Centralized incident monitoring and coordination      |
| ResolveBot              | AI-powered IT support assistance                      |
| Personal Analytics      | Employee-focused ticket and account statistics        |
| Feedback Management     | Collect and manage employee feedback                  |
| Service Catalog         | Browse available IT services                          |
| Knowledge Base          | Self-service support information                      |
| Notifications           | Track important ticket and support activities         |
| Theme Management        | Dark and light mode                                   |
| Responsive Loaders      | Context-specific loading and transition feedback      |

---

## User Roles

ResolveIT supports different application experiences based on user responsibilities.

### 1. Employee

Employees can:

- Register and securely log in.
- Create and submit IT support tickets.
- View their submitted tickets.
- Track ticket status and progress.
- View ticket history and updates.
- Receive notifications.
- Book IT support appointments.
- Explore the service catalog.
- Access knowledge base resources.
- Interact with ResolveBot.
- View personal support analytics.
- Submit feedback on support experiences.

### 2. Support Engineer

Support engineers can:

- View assigned support tickets.
- Manage ticket status and progress.
- Work on incident resolution.
- Review ticket information and activity.
- Manage support appointments.
- Monitor SLA commitments.
- Receive relevant notifications.
- Coordinate with employees and administrators.

### 3. Administrator

Administrators can:

- Manage employee and support accounts.
- Activate and deactivate user accounts.
- Review user lifecycle history.
- Monitor tickets and support operations.
- Manage technician assignments.
- Monitor incidents and SLA performance.
- Review feedback and improvement actions.
- Analyze service desk performance.
- Manage support workflows and organizational resources.

---

## Core Features

### 1. Authentication and Authorization

Secure application access is provided through JWT-based authentication.

Capabilities include:

- User registration and login.
- Password-based authentication.
- JWT token generation and verification.
- Protected frontend routes.
- Backend authentication middleware.
- Role-based access control.
- Session invalidation through account lifecycle controls.

Public registration creates employee accounts. Administrative privileges are protected from unauthorized registration or role escalation.

### 2. IT Ticket Management

The ticket management module is the central component of ResolveIT.

**Employee capabilities**

- Submit technical support requests.
- Provide issue descriptions and relevant information.
- View submitted tickets.
- Monitor ticket progress.
- Review ticket activity and updates.

**Support capabilities**

- Access assigned tickets.
- Update ticket status.
- Manage issue resolution.
- Coordinate ticket assignments and progress.

**Administrative capabilities**

- Monitor organizational ticket activity.
- Review support workloads.
- Coordinate support assignments.
- Track operational performance.

Typical ticket lifecycle:

```mermaid
flowchart TD
    A["Employee creates ticket"] --> B["Ticket submitted"]
    B --> C["Ticket assignment"]
    C --> D["Support engineer reviews"]
    D --> E["Issue investigation"]
    E --> F{"Resolved?"}
    F -->|No| E
    F -->|Yes| G["Resolution submitted"]
    G --> H["Ticket closed"]
    H --> I["Employee feedback"]
```

### 3. User Lifecycle Management

Administrators can manage the lifecycle of employee and support accounts.

Features include:

- Search and filter user accounts.
- View individual account details.
- Activate and deactivate accounts.
- Require a reason for status changes.
- Review account lifecycle audit history.
- Invalidate existing sessions after account status changes.

**Administrative API endpoints**

| Method | Endpoint                           | Purpose                           |
| ------ | ---------------------------------- | --------------------------------- |
| GET    | `/api/admin/users`                 | List user accounts                |
| GET    | `/api/admin/users/:userId`         | Retrieve account details          |
| PATCH  | `/api/admin/users/:userId/status`  | Activate or deactivate an account |
| GET    | `/api/admin/users/:userId/history` | Retrieve lifecycle history        |

**Important safeguards**

- Administrators cannot change their own account status.
- The last active administrator cannot be deactivated.
- Support engineers cannot be deactivated while open tickets or upcoming appointments remain assigned.
- Account lifecycle changes are recorded as separate `USER_AUDIT` records.
- Session versions are incremented to invalidate existing sessions.

### 4. IT Support Appointment Booking

Employees can schedule IT assistance without relying on informal communication.

Features include:

- Request remote or in-person assistance.
- Select available appointment slots.
- Automatic appointment confirmation.
- Automatic support engineer assignment.
- Default appointment duration of 30 minutes.
- Appointment management for employees and engineers.

The appointment workflow improves coordination between employees and support personnel.

### 5. SLA Tracking and Escalation Management

The SLA module helps monitor support commitments and ticket response expectations.

Key capabilities include:

- Monitor ticket SLA deadlines.
- Track support progress against expected timelines.
- Identify tickets approaching SLA deadlines.
- Highlight overdue tickets.
- Support escalation workflows.
- Provide administrators with SLA visibility.

The objective is to improve accountability and reduce delays in resolving IT incidents.

### 6. Incident Command Center

The Incident Command Center provides administrators with a centralized view of IT incidents and operational support activity.

Its intended capabilities include:

- Incident monitoring.
- Incident status visibility.
- Prioritization and coordination.
- Support activity tracking.
- Incident response oversight.
- Centralized operational awareness.

### 7. ResolveBot – AI-Powered Support Assistant

ResolveBot provides an AI-assisted interface for employee IT support.

Capabilities include:

- Interactive employee support conversations.
- Assistance with common IT-related questions.
- Guided troubleshooting.
- Support information and suggestions.
- Typing and thinking indicators during responses.

The AI integration is designed to improve access to support information and reduce repetitive support queries.

### 8. Personal Analytics

The Personal Analytics module focuses on individual employee support activity.

Employees can use their analytics dashboard to understand their support history and activity.

Potential dashboard metrics include:

- Total tickets submitted.
- Open and resolved tickets.
- Ticket status distribution.
- Historical support activity.
- Personal support trends.

These insights help employees understand their IT support usage.

### 9. Employee Feedback Experience

The feedback module enables employees to share their experiences after receiving IT support.

**Ticket feedback**

Employees can provide:

- Overall experience rating.
- Resolution quality rating.
- Support quality rating.
- Resolution confirmation.
- Optional comments.

Ratings use a 1–5 scale.

**General feedback**

Employees can submit suggestions, comments, and service improvement feedback. Anonymous submissions are supported.

**Feedback follow-up**

Employees can review feedback status and respond when an improvement action requires confirmation.

**Administrator feedback dashboard**

Administrators can:

- View submitted feedback.
- Filter and review feedback records.
- Monitor rating statistics.
- Identify feedback requiring attention.
- Create improvement actions.
- Track improvement action progress.

Improvement action statuses include:

- `OPEN`
- `IN_PROGRESS`
- `UNDER_REVIEW`
- `COMPLETED`

The feedback analysis uses deterministic keyword-based classification and should not be interpreted as an LLM-based sentiment model.

> **Implementation status:** Employee Feedback Experience is being restored through PR #22. Confirm that the PR is merged and validated before presenting this feature as available in the production application.

### 10. Service Catalog

The Service Catalog provides employees with a structured view of IT services offered by the organization.

It helps employees understand available support services and identify the appropriate service for their requirements.

### 11. Knowledge Base

The Knowledge Base supports self-service IT assistance through organized support information.

It is intended to help employees find troubleshooting guidance and resolve common technical issues without always requiring a support ticket.

### 12. Notification Management

ResolveIT provides notification capabilities for important support activities.

Examples include:

- Ticket creation and updates.
- Ticket assignment.
- Status changes.
- Appointment-related activities.
- Relevant support workflow updates.

Notifications help employees, engineers, and administrators stay informed.

### 13. Dark and Light Theme

ResolveIT includes a theme management experience with:

- Dark mode.
- Light mode.
- Centralized theme state.
- Consistent styling across application components.
- Theme-aware UI elements.

### 14. Responsive Loading Experience

The application uses different loading experiences depending on the operation.

| Loader               | Purpose                     |
| -------------------- | --------------------------- |
| App Loader           | Initial application loading |
| Ticket Loader        | Dashboard API requests      |
| Ticket Skeleton      | Ticket list loading         |
| Ticket Submit Loader | Ticket creation             |
| Status Transition    | Ticket status updates       |
| ResolveBot Typing    | AI response generation      |

The loading system also considers responsive layouts and reduced-motion accessibility preferences.

---

## System Architecture

ResolveIT follows a frontend–backend architecture with cloud-hosted application services and database integration.

### High-Level Architecture

```mermaid
flowchart TB
    U["Employees / Support Engineers / Administrators"]

    subgraph Frontend["Frontend – Vercel"]
        R["React Application"]
        UI["Role-Based Dashboards"]
        API["Axios / REST API Client"]
    end

    subgraph Backend["Backend – Render"]
        E["Node.js + Express"]
        AUTH["JWT Authentication"]
        RBAC["Authorization Middleware"]
        MOD["Application Modules"]
    end

    subgraph Storage["Data Layer"]
        DDB[("AWS DynamoDB")]
        SQL[("SQLite – Where configured")]
    end

    AI["AI Provider / ResolveBot Integration"]

    U --> R
    R --> UI
    UI --> API
    API --> E
    E --> AUTH
    AUTH --> RBAC
    RBAC --> MOD
    MOD --> DDB
    MOD --> SQL
    MOD --> AI
```

*The diagram represents the logical architecture. Actual storage usage depends on the active backend configuration and migrated modules.*

### Application Request Flow

1. A user interacts with the React frontend.
2. The frontend sends an API request through Axios.
3. The Express backend receives the request.
4. Authentication middleware verifies the user's identity.
5. Authorization middleware checks role and access permissions.
6. The relevant application module processes the request.
7. Database operations are performed.
8. The backend returns a structured response.
9. The frontend updates the interface.

---

## Application Workflows

### Employee Workflow

```mermaid
flowchart TD
    A["Employee Login"] --> B["Employee Dashboard"]
    B --> C["Create Support Ticket"]
    B --> D["Book IT Appointment"]
    B --> E["Explore Service Catalog"]
    B --> F["Open ResolveBot"]
    B --> G["View Personal Analytics"]

    C --> H["Track Ticket"]
    H --> I["Receive Resolution"]
    I --> J["Submit Feedback"]
```

### Support Engineer Workflow

```mermaid
flowchart TD
    A["Engineer Login"] --> B["Engineer Dashboard"]
    B --> C["View Assigned Tickets"]
    B --> D["Manage Appointments"]
    C --> E["Investigate Issue"]
    E --> F["Update Ticket Status"]
    F --> G["Resolve Ticket"]
    G --> H["Employee Receives Update"]
```

### Administrator Workflow

```mermaid
flowchart TD
    A["Administrator Login"] --> B["Admin Dashboard"]
    B --> C["User Management"]
    B --> D["Ticket Monitoring"]
    B --> E["SLA Monitoring"]
    B --> F["Incident Command Center"]
    B --> G["Feedback Management"]
    B --> H["Operational Analytics"]

    C --> I["Account Lifecycle Audit"]
    G --> J["Improvement Actions"]
```

---

## Database Design

ResolveIT uses cloud database integration to support application data management.

### AWS DynamoDB

DynamoDB provides NoSQL storage for application records.

The project has used DynamoDB for ticket storage and has included migration work for user and notification data.

The project also uses a numeric identifier convention for relevant records.

Examples of logical record types include:

| Record type   | Purpose                              |
| ------------- | ------------------------------------ |
| Tickets       | IT support request information       |
| Users         | Employee and support account records |
| Notifications | User-related notification records    |
| USER_AUDIT    | Account lifecycle history            |
| Feedback      | Employee feedback records            |
| Appointments  | IT support scheduling records        |

*The exact table names, partition keys, and record structures must match the deployed DynamoDB configuration.*

### SQLite

SQLite has also been used in the backend for local or configured application persistence, including user and notification data in earlier project versions.

The active deployment's database configuration should be checked before assuming every record type is stored in DynamoDB.

### Data Relationship Overview

```mermaid
erDiagram
    USER ||--o{ TICKET : creates
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ APPOINTMENT : requests
    USER ||--o{ FEEDBACK : submits
    USER ||--o{ USER_AUDIT : has
    TICKET ||--o{ FEEDBACK : receives
    TICKET }o--o| USER : assigned_to
    APPOINTMENT }o--o| USER : assigned_engineer
```

*This diagram describes logical relationships, not enforced relational foreign keys in DynamoDB.*

---

## Security and Access Control

Security is an important part of ResolveIT's application architecture.

Implemented security mechanisms and safeguards include:

- JWT-based authentication.
- Protected application routes.
- Backend authentication middleware.
- Role-based authorization.
- Server-side access checks.
- Account lifecycle safeguards.
- Session invalidation after account status changes.
- Validation of sensitive administrative operations.
- Environment-based secret configuration.
- Protection against unauthorized access to employee records.

Sensitive credentials must never be hardcoded or committed to the repository.

---

## Technology Stack

| Category             | Technologies                       |
| -------------------- | ---------------------------------- |
| Frontend             | React.js, JavaScript, HTML5, CSS3  |
| Build Tool           | Vite                               |
| Styling              | CSS, Tailwind CSS                  |
| Routing              | React Router                       |
| API Integration      | Axios, REST APIs                   |
| Backend              | Node.js                            |
| Backend Framework    | Express.js                         |
| Authentication       | JSON Web Tokens                    |
| Cloud Database       | AWS DynamoDB                       |
| Local Database       | SQLite                             |
| Cloud SDK            | AWS SDK for JavaScript             |
| AI Integration       | ResolveBot AI provider integration |
| Charts and Analytics | Recharts                           |
| Icons                | Lucide React                       |
| Frontend Hosting     | Vercel                             |
| Backend Hosting      | Render                             |
| Version Control      | Git and GitHub                     |
| Testing              | Node.js test runner, c8            |

---

## Project Structure

```text
Cloud-Based-IT-HelpDesk-Managament-System/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── loaders/
│   │   │   ├── AnalyticsDashboard.jsx
│   │   │   ├── EmployeeFeedback.jsx
│   │   │   ├── EmployeeAppointments.jsx
│   │   │   ├── EngineerAppointments.jsx
│   │   │   ├── ServiceCatalog.jsx
│   │   │   ├── UserManagement.jsx
│   │   │   └── ...
│   │   ├── pages/
│   │   ├── services/
│   │   ├── context/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── src/
│   │   ├── feedback/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── services/
│   │   ├── repositories/
│   │   └── server.js
│   ├── tests/
│   ├── scripts/
│   ├── package.json
│   └── package-lock.json
│
├── README.md
└── .gitignore
```

*This is a representative structure. Refer to the actual repository for the complete directory and module organization.*

---

## Getting Started

### Prerequisites

Install the following tools:

- Node.js and npm.
- Git.
- AWS account.
- Configured DynamoDB resources and permissions.
- A code editor such as Visual Studio Code.

### 1. Clone the repository

```bash
git clone https://github.com/praveenchapala/Cloud-Based-IT-HelpDesk-Managament-System.git

cd Cloud-Based-IT-HelpDesk-Managament-System
```

### 2. Configure the backend

```bash
cd backend
npm ci
```

Create a `.env` file inside the backend directory.

```env
PORT=5000
NODE_ENV=development

JWT_SECRET=your_secure_jwt_secret

AWS_REGION=your_aws_region
DYNAMODB_TABLE=your_dynamodb_table

RESOLVEIT_DB_PATH=./data/resolveit.db
```

Configure AWS credentials through a supported credentials provider or IAM role.

Do not commit the `.env` file.

### 3. Start the backend

Use the development command defined in the backend package configuration:

```bash
npm run dev
```

The backend typically runs at:

```text
http://localhost:5000
```

### 4. Configure the frontend

Open another terminal:

```bash
cd frontend
npm ci
```

Create a `.env` file in the frontend directory:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

### 5. Start the frontend

```bash
npm run dev
```

Open:

```text
http://localhost:5173
```

---

## Environment Configuration

| Variable            | Description                                                     |
| ------------------- | --------------------------------------------------------------- |
| `PORT`              | Backend server port                                             |
| `NODE_ENV`          | Application environment                                         |
| `JWT_SECRET`        | JWT signing secret                                              |
| `AWS_REGION`        | AWS deployment region                                           |
| `DYNAMODB_TABLE`    | Configured DynamoDB table                                       |
| `RESOLVEIT_DB_PATH` | SQLite database location, where configured                      |
| `VITE_API_BASE_URL` | Frontend backend API URL                                        |
| `GEMINI_API_KEY`    | Gemini API key, if Gemini is the configured ResolveBot provider |

Additional variables may be required depending on the active backend modules and deployment configuration.

**Security reminder:** Never expose AWS credentials, JWT secrets, AI provider keys, or other sensitive values in frontend environment variables or GitHub.

---

## Testing and Quality

ResolveIT includes automated backend tests and frontend quality checks.

### Backend

```bash
cd backend

npm ci
npm test
npm audit
```

### Frontend

```bash
cd frontend

npm ci
npm run lint
npm run build
npm audit
```

These checks help verify:

- Backend application behavior.
- API and authorization logic.
- Regression protection.
- Frontend code quality.
- Production build compatibility.
- Dependency security.

---

## Deployment

ResolveIT uses separate hosting environments for its frontend and backend.

### Frontend – Vercel

1. Connect the GitHub repository to Vercel.
2. Set the root directory to `frontend`.
3. Configure `VITE_API_BASE_URL`.
4. Set the build command to `npm run build`.
5. Set the output directory to `dist`.
6. Deploy the application.

### Backend – Render

1. Connect the GitHub repository to Render.
2. Set the root directory to `backend`.
3. Configure backend environment variables.
4. Configure the required AWS credentials and permissions.
5. Configure persistent storage if SQLite is used in production.
6. Deploy the backend service.

### Live Application Links

| Component         | URL                                                                                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend          | [https://resolveit-cloud-platform.vercel.app](https://resolveit-cloud-platform.vercel.app)                                                                 |
| Backend API       | [https://resolveit-backend-knqh.onrender.com/api](https://resolveit-backend-knqh.onrender.com/api)                                                         |
| GitHub Repository | [https://github.com/praveenchapala/Cloud-Based-IT-HelpDesk-Managament-System](https://github.com/praveenchapala/Cloud-Based-IT-HelpDesk-Managament-System) |

---

## Future Enhancements

Potential areas for further development include:

- Real-time ticket updates using WebSockets.
- Advanced AI-based ticket classification.
- More comprehensive reporting and analytics.
- Automated SLA escalation notifications.
- Expanded knowledge base and self-service workflows.
- Email and messaging integrations.
- Advanced audit and compliance reporting.
- Improved accessibility and internationalization.
- Automated deployment and integration testing.

---

## What I Learned

Developing ResolveIT provided practical experience in:

- Full-stack application development using React and Node.js.
- Designing RESTful APIs with Express.
- Implementing JWT authentication and authorization.
- Working with AWS DynamoDB and SQLite.
- Managing application data and database migration.
- Building role-based application workflows.
- Developing cloud-hosted applications.
- Implementing appointment and ticket management workflows.
- Designing analytics and dashboard interfaces.
- Integrating AI-assisted support functionality.
- Implementing automated testing and regression checks.
- Managing feature branches, pull requests, and Git workflows.
- Debugging application and deployment issues.

---

## Author

**Chapala Praveen**

Computer Science and Engineering – AI & ML

\<p align="left">   \<a href="[https://github.com/praveenchapala](https://github.com/praveenchapala)">     \<img src="[https://img.shields.io/badge/GitHub-Praveen%20Chapala-181717?style=for-the-badge&logo=github](https://img.shields.io/badge/GitHub-Praveen%20Chapala-181717?style=for-the-badge\&logo=github)" alt="GitHub Profile" />   \</a> \</p>

---

\<p align="center">
&#x20; \*\*ResolveIT – Less Disruption. More Resolution.\*\*
\</p>

\<p align="center">
&#x20; If you find this project useful, consider giving the repository a star!
\</p>
