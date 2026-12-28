# ETHIO LIVESTOCK AI — Database ER Diagram

All tables use `UUID` primary keys (`gen_random_uuid()`), `created_at` / `updated_at` audit timestamps, soft-delete (`deleted_at`) where appropriate, and strict tenant isolation (`owner_id` / `farm_id` / `organization_id`).

```mermaid
erDiagram
    users ||--o{ user_profiles : has
    users ||--o{ user_roles : assigned
    roles ||--o{ user_roles : grants
    users ||--o{ sessions : owns
    users ||--o{ consent_records : gives
    organizations ||--o{ organization_members : contains
    users ||--o{ organization_members : belongs_to

    regions ||--o{ zones : contains
    zones ||--o{ woredas : contains
    woredas ||--o{ kebeles : contains
    kebeles ||--o{ localities : contains
    localities ||--o{ farm_locations : locates

    users ||--o{ farms : owns
    farms ||--o| farm_locations : situated_at
    farms ||--o{ farm_workers : employs
    farms ||--o{ farm_assets : holds
    farms ||--o{ feed_inventory : stores
    farms ||--o{ water_resources : manages
    farms ||--o{ pasture_records : tracks

    species ||--o{ breeds : categorizes
    farms ||--o{ animals : raises
    breeds ||--o{ animals : defines
    farms ||--o{ animal_batches : manages
    animals ||--o{ animal_events : logs
    animals ||--o{ breeding_records : participates
    animals ||--o{ production_records : yields
    animals ||--o{ mortality_records : records
    animals ||--o{ livestock_transfers : moves

    users ||--o| veterinary_profiles : certified_as
    animals ||--o{ health_records : has
    health_records ||--o{ symptoms : presents
    animals ||--o{ disease_reports : triggers
    disease_reports ||--o{ disease_cases : escalates_to
    disease_cases ||--o{ treatments : receives
    treatments ||--o{ prescriptions : includes
    animals ||--o{ vaccinations : immunized_with
    farms ||--o{ appointments : schedules

    farms ||--o{ transactions : records
    transactions ||--o| income : classifies_as
    transactions ||--o| expenses : classifies_as
    farms ||--o{ invoices : issues
    invoices ||--o{ payments : settled_by

    users ||--o{ ai_interactions : asks
    farms ||--o{ ai_recommendations : receives
    farms ||--o{ prediction_records : forecasts
    regions ||--o{ risk_alerts : monitors

    farms ||--o{ devices : hosts
    devices ||--o{ sensor_readings : emits
    devices ||--o{ device_alerts : triggers

    farms ||--o{ listings : publishes
    listings ||--o{ orders : fulfills
    orders ||--o{ reviews : rated_by
    orders ||--o{ disputes : contested_in

    users ||--o{ credit_passports : issued_to
    credit_passports ||--o{ passport_evidence : backed_by
    credit_passports ||--o{ digital_signatures : signed_with
    signing_key_metadata ||--o{ digital_signatures : signs
    credit_passports ||--o{ verification_events : verified_in
    credit_passports ||--o{ passport_access_logs : audited_in

    users ||--o| extension_workers : registered_as
    extension_workers ||--o{ field_visits : conducts
    field_visits ||--o{ visit_observations : records

    users ||--o{ sync_devices : registers
    sync_devices ||--o{ sync_operations : queues
    sync_operations ||--o{ sync_conflicts : flags
```
