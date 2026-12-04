// Pembuat klien Groq. Pembatas laju dipindah ke ../rateLimit (dipakai juga endpoint non-AI).
import Groq from "groq-sdk";

export { bataniLaju } from "../rateLimit";

export function buatGroq(apiKey: string) {
  return new Groq({ apiKey });
}
