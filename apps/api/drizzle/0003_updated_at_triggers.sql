-- updated_at automatico (funcao set_updated_at criada em 0000)
CREATE TRIGGER "users_set_updated_at" BEFORE UPDATE ON "users" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "tenants_set_updated_at" BEFORE UPDATE ON "tenants" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "tenant_settings_set_updated_at" BEFORE UPDATE ON "tenant_settings" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "services_set_updated_at" BEFORE UPDATE ON "services" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "professionals_set_updated_at" BEFORE UPDATE ON "professionals" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "clients_set_updated_at" BEFORE UPDATE ON "clients" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "appointments_set_updated_at" BEFORE UPDATE ON "appointments" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "tenant_subscriptions_set_updated_at" BEFORE UPDATE ON "tenant_subscriptions" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
