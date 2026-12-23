# ResolveIT – Cloud-Based IT Help Desk Management System

<p align="center">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=25&pause=1000&color=4F7DF3&center=true&vCenter=true&width=750&lines=Welcome+to+ResolveIT;Smart+IT+Service+Desk+Platform;Report.+Track.+Manage.+Resolve." alt="ResolveIT Banner" />
</p>

<p align="center">
  <strong>A centralized cloud-based IT service management platform designed to simplify support operations, automate workflows, and improve the employee support experience.</strong>
</p>

<p align="center">
  <a href="https://resolveit-cloud-platform.vercel.app">
    <img src="https://img.shields.io/badge/Live%20Application-Visit%20ResolveIT-4F7DF3?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Application" />
  </a>
  <a href="https://github.com/praveenchapala/Cloud-Based-IT-HelpDesk-Managament-System">
    <img src="https://img.shields.io/badge/GitHub-Source%20Code-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Repository" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Frontend-React-61DAFB?style=flat&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/Backend-Node.js-339933?style=flat&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/API-Express-000000?style=flat&logo=express" alt="Express" />
  <img src="https://img.shields.io/badge/Database-AWS%20DynamoDB-4053D6?style=flat&logo=amazondynamodb" alt="AWS DynamoDB" />
  <img src="https://img.shields.io/badge/Authentication-JWT-000000?style=flat&logo=jsonwebtokens" alt="JWT" />
  <img src="https://img.shields.io/badge/Frontend%20Hosting-Vercel-000000?style=flat&logo=vercel" alt="Vercel" />
  <img src="https://img.shields.io/badge/Backend%20Hosting-Render-46E3B7?style=flat&logo=render" alt="Render" />
</p>

---

## 📑 Table of Contents

1. [Project Overview](#-project-overview)
2. [Problem Statement](#-problem-statement)
3. [Project Objectives](#-project-objectives)
4. [Platform Highlights](#-platform-highlights)
5. [User Roles](#-user-roles)
6. [Features and Functionalities](#-features-and-functionalities)
7. [System Architecture](#-system-architecture)
8. [Application Workflows](#-application-workflows)
9. [Database Architecture](#-database-architecture)
10. [Security and Access Control](#-security-and-access-control)
11. [Technology Stack](#-technology-stack)
12. [Project Structure](#-project-structure)
13. [Getting Started](#-getting-started)
14. [Environment Variables](#-environment-variables)
15. [API Overview](#-api-overview)
16. [Testing and Quality Assurance](#-testing-and-quality-assurance)
17. [Deployment](#-deployment)
18. [Future Enhancements](#-future-enhancements)
19. [What I Learned](#-what-i-learned)
20. [Author](#-author)

---

## 🚀 Project Overview

**ResolveIT** is a full-stack, cloud-based IT Help Desk Management System developed to centralize and streamline organizational IT support operations.

Traditional IT support processes often depend on emails, manual issue tracking, disconnected communication channels, and time-consuming coordination between employees and IT teams.

ResolveIT addresses these challenges by providing a centralized platform where employees can report technical issues, monitor ticket progress, schedule IT assistance, and access self-service support resources.

The application provides dedicated experiences for three primary user roles:

- **Employees:** Submit tickets, track issues, book appointments, and access support resources.
- **Support Engineers:** Manage assigned tickets, coordinate appointments, and resolve technical incidents.
- **Administrators:** Manage users, monitor operations, coordinate incidents, and analyze service desk performance.

Built using React, Node.js, Express, and AWS services, ResolveIT brings together full-stack development, cloud integration, authentication, database management, analytics, and workflow automation.

## 🎯 Problem Statement

Traditional IT support processes face several operational challenges:

- Support requests are scattered across emails and communication channels.
- Employees have limited visibility into issue resolution progress.
- Manual ticket assignment creates unnecessary delays.
- SLA deadlines and escalations are difficult to monitor.
- Employee support history is not always centralized.
- Administrators lack consolidated operational insights.
- Common technical questions repeatedly consume support-engineer time.

ResolveIT aims to solve these challenges through centralized ticket management, role-based workflows, appointment scheduling, automated notifications, AI-assisted support, and operational analytics.

## 🎯 Project Objectives

- Centralize IT support requests and incident management.
- Improve communication between employees and support engineers.
- Provide secure role-based access to application functionality.
- Simplify IT support appointment scheduling.
- Improve visibility into ticket status and SLA performance.
- Maintain user account lifecycle records.
- Provide employee-focused support analytics.
- Collect feedback to improve IT service quality.
- Support self-service troubleshooting through ResolveBot and the Knowledge Base.

---

## ⭐ Platform Highlights

| Module | Description |
|---|---|
| Authentication | JWT-based authentication and protected routes |
| Ticket Management | Create, assign, update, and track support tickets |
| User Lifecycle Management | Manage employee and support accounts |
| Appointment Booking | Schedule remote and in-person IT assistance |
| SLA Tracking | Monitor service deadlines and escalations |
| Incident Command Center | Centralized incident monitoring |
| ResolveBot | AI-assisted IT support |
| Personal Analytics | Employee-focused support statistics |
| Employee Feedback | Collect and manage support feedback |
| Service Catalog | Browse available IT services |
| Knowledge Base | Self-service troubleshooting resources |
| Notifications | Track important support activities |
| Theme Management | Dark and light themes |
| Responsive Loaders | Context-specific loading experiences |

---

## 👥 User Roles

### 1. Employee

Employees can:

- Register and log in securely.
- Create and submit IT support tickets.
- View submitted tickets.
- Track ticket status and progress.
- Review ticket history and updates.
- Receive notifications.
- Book remote or in-person IT appointments.
- Explore the IT Service Catalog.
- Access Knowledge Base resources.
- Interact with ResolveBot.
- View personal support analytics.
- Submit feedback about support experiences.

### 2. Support Engineer

Support engineers can:

- View assigned support tickets.
- Review reported technical issues.
- Update ticket status and progress.
- Investigate and resolve incidents.
- Manage assigned support appointments.
- Monitor SLA commitments.
- Receive relevant notifications.
- Coordinate support activities.

### 3. Administrator

Administrators can:

- Manage employee and support accounts.
- Activate and deactivate user accounts.
- Review user lifecycle audit history.
- Monitor organizational ticket activity.
- Manage support assignments.
- Monitor SLA performance.
- Coordinate incidents.
- Review employee feedback.
- Create and track improvement actions.
- Monitor operational analytics.

---

## 🛠 Features and Functionalities

### 1. Authentication and Authorization

ResolveIT provides secure application access through JWT-based authentication.

**Features:**

- User registration and login.
- JWT token generation and verification.
- Protected frontend routes.
- Backend authentication middleware.
- Role-based authorization.
- Restricted administrative operations.
- Session invalidation after account lifecycle changes.

Public registration is designed to create employee accounts. Administrative privileges must not be granted through public registration.

### 2. IT Ticket Management

The ticket management module is the core of ResolveIT.

**Employee functionality:**

- Create technical support requests.
- Provide issue descriptions and relevant information.
- View submitted tickets.
- Track ticket progress.
- Review updates and resolution information.

**Support engineer functionality:**

- Access assigned tickets.
- Investigate technical issues.
- Update ticket status.
- Manage resolution progress.

**Administrator functionality:**

- Monitor organizational ticket activity.
- Review support workloads.
- Coordinate assignments.
- Track operational performance.

### 3. User Lifecycle Management

Administrators can manage employee and support account lifecycles.

**Features:**

- View all user accounts.
- Search and filter by role or status.
- View individual account details.
- Activate or deactivate accounts.
- Require a reason for account status changes.
- Review account lifecycle audit history.
- Invalidate existing sessions after account status changes.

**Administrative API endpoints:**

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/admin/users` | List user accounts |
| GET | `/api/admin/users/:userId` | Retrieve account details |
| PATCH | `/api/admin/users/:userId/status` | Activate or deactivate an account |
| GET | `/api/admin/users/:userId/history` | Retrieve lifecycle history |

**Account safeguards:**

- Administrators cannot change their own account status.
- The last active administrator cannot be deactivated.
- Support engineers cannot be deactivated while open tickets or upcoming appointments remain assigned.
- Lifecycle changes are recorded as separate `USER_AUDIT` records.
- Account session versions are incremented to invalidate existing sessions.

### 4. IT Support Appointment Booking

Employees can schedule IT assistance through a structured appointment workflow.

**Features:**

- Request remote or in-person IT support.
- Schedule support appointments.
- Automatic appointment confirmation.
- Automatic support engineer assignment.
- Default appointment duration of 30 minutes.
- Appointment visibility for employees and engineers.

This module improves coordination between employees and support personnel.

### 5. SLA Tracking and Escalation Management

The SLA module helps monitor support commitments and ticket resolution expectations.

**Capabilities:**

- Monitor ticket SLA deadlines.
- Track ticket progress against expected timelines.
- Identify tickets approaching deadlines.
- Highlight overdue tickets.
- Support escalation workflows.
- Provide administrators with SLA visibility.

The objective is to improve support accountability and reduce delays.

### 6. Incident Command Center

The Incident Command Center provides administrators with a centralized operational view of IT incidents.

**Capabilities include:**

- Incident monitoring.
- Incident status visibility.
- Incident prioritization.
- Support coordination.
- Incident response oversight.
- Centralized operational awareness.

### 7. ResolveBot – AI-Powered Support Assistant

ResolveBot provides an AI-assisted interface for employee IT support.

**Capabilities:**

- Interactive support conversations.
- Assistance with common IT-related questions.
- Guided troubleshooting.
- Support information and suggestions.
- Typing and thinking indicators while responses are generated.

ResolveBot aims to improve access to support information and reduce repetitive support queries.

### 8. Personal Analytics

The Personal Analytics module focuses on individual employee support activity.

**Dashboard insights include:**

- Total tickets submitted.
- Open and resolved tickets.
- Ticket status distribution.
- Historical support activity.
- Personal support trends.

This module helps employees understand their support usage and ticket history.

### 9. Employee Feedback Experience

The feedback module enables employees to share their experiences after receiving IT support.

**Ticket feedback:**

Employees can provide:

- Overall experience rating.
- Resolution quality rating.
- Support quality rating.
- Resolution confirmation.
- Optional comments.

Ratings use a 1–5 scale.

**General feedback:**

Employees can submit suggestions and service improvement feedback. Anonymous submissions are supported.

**Feedback follow-up:**

Employees can review feedback status and respond when an improvement action requires confirmation.

**Administrator feedback dashboard:**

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

Feedback classification uses deterministic keyword-based analysis rather than claiming an LLM-based sentiment model.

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

| Loader | Purpose |
|---|---|
| App Loader | Initial application loading |
| Ticket Loader | Dashboard API requests |
| Ticket Skeleton | Ticket list loading |
| Ticket Submit Loader | Ticket creation |
| Status Transition | Ticket status updates |
| ResolveBot Typing | AI response generation |

The loading system also considers responsive layouts and reduced-motion accessibility preferences.

---

## 🏗 System Architecture

ResolveIT follows a frontend–backend architecture with cloud-hosted application services and database integration.

### High-Level Architecture

```mermaid
flowchart TB
    U["Employees / Support Engineers / Administrators"]

    subgraph Frontend["Frontend - Vercel"]
        R["React Application"]
        UI["Role-Based Dashboards"]
        API["Axios / REST API Client"]
    end

    subgraph Backend["Backend - Render"]
        E["Node.js + Express"]
        AUTH["JWT Authentication"]
        RBAC["Authorization Middleware"]
        MOD["Application Modules"]
    end

    subgraph Storage["Data Layer"]
        DDB[("AWS DynamoDB")]
        SQL[("SQLite - Where Configured")]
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

*This diagram represents the logical architecture. Actual database usage depends on the active backend configuration and migrated modules.*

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

## 🔄 Application Workflows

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

## 🗄 Database Architecture

ResolveIT uses cloud database integration to support application data management.

### AWS DynamoDB

Amazon DynamoDB provides NoSQL database storage for application records.

The project has used DynamoDB for ticket storage and has included migration work for user and notification data.

The backend also uses numeric identifiers for relevant records.

Examples of logical record types include:

| Record Type | Purpose |
|---|---|
| Tickets | IT support request information |
| Users | Employee and support account records |
| Notifications | User-related notification records |
| USER_AUDIT | Account lifecycle history |
| Feedback | Employee feedback records |
| Appointments | IT support scheduling records |

The exact table names, partition keys, and record structures must match the deployed DynamoDB configuration.

### SQLite

SQLite has also been used in the backend for local or configured application persistence, including user and notification data in earlier project versions.

The active deployment configuration should be checked before assuming that every record type is stored in DynamoDB.

### Logical Data Relationship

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

*This diagram describes logical relationships and does not imply that DynamoDB enforces relational foreign keys.*

---

## 🔐 Security and Access Control

Security is an important part of ResolveIT's application architecture.

Security mechanisms and safeguards include:

- JWT-based authentication.
- Protected frontend routes.
- Backend authentication middleware.
- Role-based authorization.
- Server-side access checks.
- Account lifecycle safeguards.
- Session invalidation after account status changes.
- Validation of sensitive administrative operations.
- Environment-based secret configuration.
- Protection against unauthorized access to employee records.

**Security best practices:**

- Never hardcode secrets or credentials.
- Never commit `.env` files.
- Use appropriate AWS IAM permissions.
- Keep API keys and database credentials on the backend.
- Validate incoming API requests.
- Restrict administrative operations to authorized users.

---

## 💻 Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, JavaScript, HTML5, CSS3 |
| Build Tool | Vite |
| Styling | Tailwind CSS, CSS |
| Routing | React Router |
| API Integration | Axios, REST APIs |
| Backend | Node.js |
| Backend Framework | Express.js |
| Authentication | JSON Web Tokens |
| Cloud Database | AWS DynamoDB |
| Local Database | SQLite |
| Cloud SDK | AWS SDK for JavaScript |
| AI Integration | ResolveBot AI provider integration |
| Analytics and Charts | Recharts |
| Icons | Lucide React |
| Frontend Hosting | Vercel |
| Backend Hosting | Render |
| Version Control | Git and GitHub |
| Testing | Node.js Test Runner, c8 |

---

## 📁 Project Structure

```text
Cloud-Based-IT-HelpDesk-Managament-System/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── loaders/
│   │   │   │   ├── AppLoader.jsx
│   │   │   │   ├── ResolveBotTyping.jsx
│   │   │   │   ├── StatusTransition.jsx
│   │   │   │   ├── TicketLoader.jsx
│   │   │   │   ├── TicketSkeleton.jsx
│   │   │   │   └── TicketSubmitLoader.jsx
│   │   │   ├── AnalyticsDashboard.jsx
│   │   │   ├── EmployeeAppointments.jsx
│   │   │   ├── EmployeeFeedback.jsx
│   │   │   ├── EngineerAppointments.jsx
│   │   │   ├── ServiceCatalog.jsx
│   │   │   ├── TechnicianManagement.jsx
│   │   │   └── UserManagement.jsx
│   │   ├── services/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
│
├── backend/
│   ├── src/
│   │   ├── feedback/
│   │   │   ├── feedbackRepository.js
│   │   │   ├── feedbackRoutes.js
│   │   │   └── feedbackService.js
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

*This is a representative project structure. Refer to the actual repository for the complete directory and module organization.*

---

## ⚙ Getting Started

Follow these instructions to run ResolveIT locally.

### Prerequisites

Install the following:

- Node.js and npm.
- Git.
- AWS account.
- Configured DynamoDB resources and permissions.
- Visual Studio Code or another code editor.

Use the Node.js version supported by the project's native dependencies and package configuration.

### 1. Clone the Repository

```bash
git clone https://github.com/praveenchapala/Cloud-Based-IT-HelpDesk-Managament-System.git

cd Cloud-Based-IT-HelpDesk-Managament-System
```

### 2. Configure the Backend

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

Configure AWS credentials using a supported credentials provider or IAM role.

### 3. Start the Backend

Use the development command defined in the backend `package.json`.

```bash
npm run dev
```

The backend typically runs at:

```text
http://localhost:5000
```

### 4. Configure the Frontend

Open another terminal:

```bash
cd frontend
npm ci
```

Create a `.env` file inside the frontend directory.

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

### 5. Start the Frontend

```bash
npm run dev
```

Open the local application:

```text
http://localhost:5173
```

---

## 🔑 Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Backend server port |
| `NODE_ENV` | Application environment |
| `JWT_SECRET` | JWT signing secret |
| `AWS_REGION` | AWS deployment region |
| `DYNAMODB_TABLE` | Configured DynamoDB table |
| `RESOLVEIT_DB_PATH` | SQLite database location, where configured |
| `VITE_API_BASE_URL` | Frontend backend API URL |
| `GEMINI_API_KEY` | Gemini API key, if Gemini is the configured ResolveBot provider |

Additional environment variables may be required depending on the active backend modules and deployment configuration.

**Important:** Never expose AWS credentials, JWT secrets, AI provider keys, or other sensitive values in frontend environment variables or GitHub.

---

## 🔌 API Overview

ResolveIT uses REST APIs for communication between the frontend and backend.

Examples of documented administrative endpoints:

| HTTP Method | Endpoint | Description |
|---|---|---|
| GET | `/api/admin/users` | Retrieve user accounts |
| GET | `/api/admin/users/:userId` | Retrieve individual user details |
| PATCH | `/api/admin/users/:userId/status` | Change account status |
| GET | `/api/admin/users/:userId/history` | Retrieve account audit history |

Other API modules support ticket management, authentication, appointments, notifications, feedback, and application-specific workflows.

The exact routes and request payloads are defined in the backend source code.

---

## 🧪 Testing and Quality Assurance

ResolveIT includes automated backend tests and frontend quality checks.

### Backend Testing

```bash
cd backend

npm ci
npm test
npm audit
```

The backend test suite uses the Node.js test runner and c8 for coverage reporting.

### Frontend Quality Checks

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

## ☁ Deployment

ResolveIT uses separate hosting environments for its frontend and backend.

### Frontend Deployment – Vercel

1. Connect the GitHub repository to Vercel.
2. Set the root directory to `frontend`.
3. Configure `VITE_API_BASE_URL`.
4. Set the build command to `npm run build`.
5. Set the output directory to `dist`.
6. Deploy the application.

### Backend Deployment – Render

1. Connect the GitHub repository to Render.
2. Set the root directory to `backend`.
3. Configure the backend environment variables.
4. Configure the required AWS credentials and permissions.
5. Configure persistent storage if SQLite is used in production.
6. Deploy the backend service.

### Live Application Links

| Component | URL |
|---|---|
| Frontend Application | https://resolveit-cloud-platform.vercel.app |
| Backend API | https://resolveit-backend-knqh.onrender.com/api |
| GitHub Repository | https://github.com/praveenchapala/Cloud-Based-IT-HelpDesk-Managament-System |

---

## 🚀 Future Enhancements

Potential areas for further development include:

- Real-time ticket updates using WebSockets.
- Advanced AI-based ticket classification and prioritization.
- More comprehensive reporting and analytics.
- Automated SLA escalation notifications.
- Expanded Knowledge Base and self-service workflows.
- Email and messaging integrations.
- Advanced audit and compliance reporting.
- Improved accessibility and internationalization.
- Automated deployment and integration testing.

---

## 📚 What I Learned

Developing ResolveIT provided practical experience in:

- Full-stack application development using React and Node.js.
- Designing RESTful APIs with Express.
- Implementing JWT authentication and authorization.
- Working with AWS DynamoDB and SQLite.
- Managing application data and database migration.
- Building role-based application workflows.
- Developing cloud-hosted applications.
- Implementing ticket and appointment management.
- Designing analytics and dashboard interfaces.
- Integrating AI-assisted support functionality.
- Implementing automated testing and regression checks.
- Managing feature branches, pull requests, and Git workflows.
- Debugging application and deployment issues.

---

## 👨‍💻 Author

**Chapala Praveen**

Computer Science and Engineering – AI & ML

<p align="left">
  <a href="https://github.com/praveenchapala">
    <img src="https://img.shields.io/badge/GitHub-Praveen%20Chapala-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Profile" />
  </a>
</p>

---

<p align="center">
  <strong>ResolveIT – Less Disruption. More Resolution.</strong>
</p>

<p align="center">
  If you find this project useful, consider giving the repository a star!
</p>
