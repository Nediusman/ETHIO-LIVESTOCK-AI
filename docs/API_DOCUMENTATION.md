# ETHIO LIVESTOCK AI — REST API Documentation

Base URL: `/api/v1` (OpenAPI 3.1 summary at `GET /api/v1/openapi.json`, health at `GET /health`).

- **Auth**: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `GET /auth/export-my-data`, `POST /auth/logout`
- **Geography & Breeds**: `GET /geography/regions`, `/regions/:id/zones`, `/zones/:id/woredas`, `/woredas/:id/kebeles`, `/breeds`
- **Farms**: `GET/POST /farms`, `GET /farms/:id`, `GET /farms/:farmId/summary`, `GET/POST /farms/:farmId/{workers,assets,feed,water,pastures,activities,documents}`
- **Livestock (6 Species)**: `GET/POST /livestock/animals`, `GET /livestock/animals/:id/timeline`, `GET/POST /livestock/{batches,production,events,breeding,offspring,mortality,transfers}`, `GET /livestock/ownership/:animalId`
- **Veterinary**: `GET /veterinary/dashboard`, `GET/POST /veterinary/profiles`, `POST /veterinary/profiles/:id/verify`, `GET/POST /veterinary/concerns`, `POST /veterinary/diagnose`, `GET/POST /veterinary/appointments`, `PATCH /veterinary/appointments/:id`, `GET/POST /veterinary/{vaccinations,campaigns}`, `GET /veterinary/surveillance`
- **AI & Search**: `POST /ai/ask`, `GET /ai/{history,recommendations,forecast,disease-risk,speech-capabilities}`, `POST /ai/image-observe`, `GET /search/multi`, `GET /search/vaccines`
- **Finance**: `GET/POST /finance/transactions`, `GET /finance/summary`, `GET/POST /finance/budgets`, `GET/POST /finance/invoices`, `GET/POST /finance/invoices/:id/payments`, `GET/POST /finance/exchange-rates`, `GET /finance/export.{csv,xls,pdf}`
- **Credit Passport**: `GET /credit-passports`, `POST /credit-passports/issue`, `POST /credit-passports/:id/revoke`, `GET/POST /credit-passports/:id/shares`, `POST /credit-passports/shares/:shareId/withdraw`, `GET /credit-passports/:id/access-logs`, `GET /verification/passport/:code`, `GET /verification/keys`
- **Marketplace**: `GET/POST /marketplace/listings`, `GET/POST /marketplace/orders`, `PATCH /marketplace/orders/:id/status`, `POST /marketplace/{reviews,disputes}`, `POST /marketplace/listings/:id/report`
- **Notifications**: `GET /notifications`, `POST /notifications/send`, `POST /notifications/:id/read`, `GET/PUT /notifications/preferences`, `GET /notifications/:id/deliveries`
- **IoT**: `GET/POST /iot/devices`, `POST /iot/devices/:id/{rotate-key,revoke,assign}`, `GET/POST /iot/readings`, `GET/POST /iot/thresholds`, `GET /iot/alerts`, `POST /iot/alerts/:id/{acknowledge,resolve}`, `GET /iot/health`
- **Climate, Extension & Gov**: `GET /weather`, `GET /climate/{insights,alerts}`, `GET /extension/dashboard`, `GET/POST /extension/{workers,visits,trainings,district-reports}`, `GET /admin/{overview,analytics,reports/export.csv}`
- **Media (R2) & Offline Sync**: `GET /media/status`, `POST /media/upload`, `GET/DELETE /media/:ownerId/:fileName`, `POST /sync/batch`, `GET /sync/{conflicts,history}`, `POST /sync/conflicts/:id/resolve`
