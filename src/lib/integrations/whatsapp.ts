import { getServerEnv } from "@/lib/env/server";
import type { WhatsAppProvider, WhatsAppResult, WhatsAppTemplateInput } from "./contracts";
import { IntegrationUnavailableError as UnavailableIntegration } from "./contracts";

export class MockWhatsAppProvider implements WhatsAppProvider {
  async sendTemplate(input: WhatsAppTemplateInput): Promise<WhatsAppResult> {
    return {
      provider: "mock",
      status: "queued",
      messageId: `mock-wa-${input.templateName}-${Date.now()}`,
    };
  }
}

export class WhatsAppCloudProvider implements WhatsAppProvider {
  constructor(
    private readonly token: string,
    private readonly phoneNumberId: string,
    private readonly graphBaseUrl: string,
    private readonly graphVersion = "v22.0",
  ) {}

  async sendTemplate(input: WhatsAppTemplateInput): Promise<WhatsAppResult> {
    const response = await fetch(
      `${this.graphBaseUrl}/${this.graphVersion}/${this.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: input.to.replace(/\D/g, ""),
          type: "template",
          template: {
            name: input.templateName,
            language: { code: "pt_BR" },
            components: Object.values(input.parameters).length
              ? [
                  {
                    type: "body",
                    parameters: Object.values(input.parameters).map((text) => ({
                      type: "text",
                      text,
                    })),
                  },
                ]
              : [],
          },
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const data = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
    };

    return {
      provider: "whatsapp-cloud",
      status: response.ok ? "queued" : "failed",
      messageId: data.messages?.[0]?.id,
    };
  }
}

export function getWhatsAppProvider(): WhatsAppProvider {
  const env = getServerEnv();

  if (env.integrationsMode === "mock") {
    if (process.env.NODE_ENV === "production") {
      throw new UnavailableIntegration("Integracoes simuladas nao podem rodar em producao");
    }

    return new MockWhatsAppProvider();
  }
  if (env.whatsappAccessToken && env.whatsappPhoneNumberId) {
    return new WhatsAppCloudProvider(
      env.whatsappAccessToken,
      env.whatsappPhoneNumberId,
      env.whatsappGraphBaseUrl,
      env.whatsappGraphVersion,
    );
  }

  throw new UnavailableIntegration("Integracao WhatsApp nao configurada");
}
