export type MessageType = "text" | "media" | "deleted" | "system";

export interface Message {
  sender: string;
  /** Unix timestamp in milliseconds (use new Date(msg.timestamp) to format) */
  timestamp: number;
  text: string;
  type: MessageType;
  /** Present on Instagram exports when a message has reactions */
  reactionCount?: number;
}

export interface ParsedChat {
  platform: "whatsapp" | "instagram";
  messages: Message[];
  /** Unique human senders (excludes "System") */
  participants: string[];
  isGroup: boolean;
  /** Lines before the first valid timestamp, if any */
  skippedLines: number;
}
