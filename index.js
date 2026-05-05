
```javascript
import Anthropic from "@anthropic-ai/sdk";
import * as readline from "readline";

const client = new Anthropic();

interface BudgetItem {
  category: string;
  amount: number;
  type: "ingreso" | "gasto";
}

interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

const budgetData: BudgetItem[] = [];
const conversationHistory: ConversationMessage[] = [];

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function askQuestion(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer);
    });
  });
}

function calculateTotals(): { totalIncome: number; totalExpenses: number } {
  const totalIncome = budgetData
    .filter((item) => item.type === "ingreso")
    .reduce((sum, item) => sum + item.amount, 0);

  const totalExpenses = budgetData
    .filter((item) => item.type === "gasto")
    .reduce((sum, item) => sum + item.amount, 0);

  return { totalIncome, totalExpenses };
}

function formatBudgetSummary(): string {
  const { totalIncome, totalExpenses } = calculateTotals();
  const balance = totalIncome - totalExpenses;

  let summary = "📊 RESUMEN DEL PRESUPUESTO ACTUAL:\n";
  summary += "================================\n";

  if (budgetData.length > 0) {
    summary += "\nIngresos:\n";
    budgetData
      .filter((item) => item.type === "ingreso")
      .forEach((item) => {
        summary += `  - ${item.category}: $${item.amount.toFixed(2)}\n`;
      });

    summary += "\nGastos:\n";
    budgetData
      .filter((item) => item.type === "gasto")
      .forEach((item) => {
        summary += `  - ${item.category}: $${item.amount.toFixed(2)}\n`;
      });
  } else {
    summary += "\nNo hay elementos en el presupuesto aún.\n";
  }

  summary += "\n--------------------------------\n";
  summary += `Total Ingresos: $${totalIncome.toFixed(2)}\n`;
  summary += `Total Gastos: $${totalExpenses.toFixed(2)}\n`;
  summary += `Balance: $${balance.toFixed(2)}\n`;

  if (balance > 0) {
    summary += `✅ Superávit: $${balance.toFixed(2)}\n`;
  } else if (balance < 0) {
    summary += `⚠️ Déficit: $${Math.abs(balance).toFixed(2)}\n`;
  } else {
    summary += `⚖️ Presupuesto Balanceado\n`;
  }

  return summary;
}

async function chatWithClaude(userMessage: string): Promise<string> {
  conversationHistory.push({
    role: "user",
    content: userMessage,
  });

  const budgetContext = formatBudgetSummary();

  const systemPrompt = `Eres un asesor financiero personal amable y experto. Ayudas a los usuarios a gestionar su presupuesto mensual.

Estado actual del presupuesto:
${budgetContext}

Puedes ayudar con:
1. Agregar ingresos o gastos
2. Analizar patrones de gasto
3. Dar recomendaciones financieras
4. Calcular porcentajes y ratios de presupuesto
5. Sugerir formas de ahorrar dinero

Cuando el usuario quiera agregar un elemento, extrae:
- Categoría (ej: "Salario", "Comida", "Transporte")
- Cantidad (número)
- Tipo (ingreso o gasto)

Responde en español, siendo empático y constructivo. Si detectas que el usuario quiere agregar un gasto, confirma antes de hacerlo.`;

  try {
    const response = await client.messages.create({
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 1024,
      system: systemPrompt,
      messages: conversationHistory.map((msg) => ({
        role: msg.role,
        content: msg.content,
      })),
    });

    const assistantMessage =
      response.content[0].type === "text" ? response.content[0].text : "";

    conversationHistory.push({
      role: "assistant",
      content: assistantMessage,
    });

    // Procesar comandos automáticos
    if (
      userMessage.toLowerCase().includes("agregar") ||
      userMessage.toLowerCase().includes("añadir")
    ) {
      // Buscar patrones de cantidad en el mensaje
      const numberMatch = userMessage.match(/\$?(\d+(?:\.?\d{2})?)/);
      if (numberMatch) {
        const amount = parseFloat(numberMatch[1]);

        // Determinar tipo basado en palabras clave
        const isExpense =
          userMessage.toLowerCase().includes("gasto") ||
          userMessage.toLowerCase().includes("gasté") ||
          userMessage.toLowerCase().includes("compré") ||
          userMessage.toLowerCase().includes("pagué");

        const isIncome =
          userMessage.toLowerCase().includes("ingreso") ||
          userMessage.toLowerCase().includes("recibí") ||
          userMessage.toLowerCase().includes("gané") ||
          userMessage.toLowerCase().includes("salario");

        if (isExpense || isIncome) {
          // Extraer categoría
          let category = "Otro";
          const categoryPatterns: { [key: string]: string[] } = {
            Com