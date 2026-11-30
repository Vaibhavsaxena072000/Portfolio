// Everything the page says lives here. Edit this file to update the site.
// Wrap a phrase in **double asterisks** to highlight it (used for metrics).

import type { GlyphName } from "./glyphs";

export const profile = {
  name: "Vaibhav Saxena",
  firstName: "Vaibhav",
  lastName: "Saxena",
  role: "AI Engineer",
  location: "Jaipur, Rajasthan",
  lead: "I build real-time voice AI, RAG pipelines and computer-vision models, and ship them with FastAPI and Docker.",
  photo: "/me.jpg",
  // Where your face is in the photo (fractions of width and height), and how much to zoom in.
  photoFocus: { x: 0.47, y: 0.44 },
  photoZoom: 1.1,
  // Words the particles build one after another in the hero.
  focus: ["Voice AI", "RAG pipelines", "LLM apps", "Vector search", "Computer vision"],
  email: "ivaibhavsaxena07@gmail.com",
  links: [
    { label: "LinkedIn", href: "https://www.linkedin.com/in/vaibhav-saxena-16992a34a/" },
    { label: "GitHub", href: "https://github.com/Vaibhavsaxena072000" },
    { label: "Hugging Face", href: "https://huggingface.co/Vaibhav0710" },
  ],
};

export type Role = {
  title: string;
  org: string;
  period: string;
  current?: boolean;
  points: string[];
};

export const experience: Role[] = [
  {
    title: "AI Engineer",
    org: "Biz4Group LLC",
    period: "Feb 2026 – Present",
    current: true,
    points: [
      "Built a real-time voice AI app on EVI that handles **800+** conversations a week across mobile user workflows.",
      "WebSocket streaming pipelines for audio and AI responses, carrying **15,000** conversation events a month.",
      "Joined speech-to-text, LLM processing and text-to-speech into one loop, cutting manual user input by about **70%**.",
      "RAG pipeline on Milvus with **8,000+** vector embeddings for sharper contextual retrieval.",
      "Docker and MinIO for deployment and inference, cutting environment setup time by nearly **40%**.",
    ],
  },
  {
    title: "Data Scientist Intern",
    org: "BCG Data Science Virtual Internship",
    period: "Jul – Aug 2025",
    points: [
      "End-to-end churn analysis on **10K** customer records, identifying **5** key churn drivers.",
      "Cleaning, feature engineering and EDA in Pandas and NumPy, improving dataset reliability by **30%**.",
      "Random Forest churn model at **50%** recall for spotting high-risk customers.",
      "Five dashboards on churn and model performance, cutting stakeholder interpretation time by **40%**.",
    ],
  },
  {
    title: "Trainee",
    org: "Ford Motors",
    period: "Jun – Jul 2019",
    points: [
      "Validated **100** daily service records and streamlined workshop logging, improving tracking accuracy by **25%**.",
      "Weekly reports on recurring issues across 15–20 vehicles, making maintenance planning **30%** more efficient.",
    ],
  },
];

export type Project = {
  title: string;
  period: string;
  area: string;
  glyph: GlyphName;
  summary: string;
  points: string[];
  stack: string[];
  link?: { label: string; href: string };
};

export const projects: Project[] = [
  {
    title: "Raffy: Voice AI Companion",
    period: "2026",
    area: "Real-time voice AI",
    glyph: "bear",
    summary: "An emotional-wellness companion for children: they talk with Raffy, and guardians can follow emotional patterns over time.",
    points: [
      "Live spoken conversations on **Hume EVI**, streamed over WebSockets through a **FastAPI** relay.",
      "Long-term memory: conversation summaries stored as OpenAI embeddings in **Milvus** and recalled by meaning.",
      "Emotion detected during conversation, logged, and surfaced to guardians as history and alerts.",
      "React Native app with native Android and iOS audio: echo cancellation, noise suppression and interruption handling.",
    ],
    stack: ["Python", "FastAPI", "Hume EVI", "Milvus", "PostgreSQL", "Redis", "React Native"],
  },
  {
    title: "Voice Interview Simulator",
    period: "2025",
    area: "Voice AI",
    glyph: "mic",
    summary: "Mock interviews you answer out loud, with live transcription and automated feedback.",
    points: [
      "Real-time speech-to-text and conversational AI, supporting **100** mock interviews.",
      "FastAPI backend with Firebase for authentication, sessions and cloud storage, at **95%** session reliability.",
    ],
    stack: ["Python", "FastAPI", "Firebase", "React Native", "Speech-to-Text"],
  },
  {
    title: "Sign Language Recognition",
    period: "May – Jun 2025",
    area: "Computer vision",
    glyph: "hand",
    summary: "A ConvLSTM that recognises sign language from video, running live on Hugging Face.",
    points: [
      "Trained on custom video datasets to **95%** accuracy.",
      "Data augmentation and OpenCV frame preprocessing lifted model performance before deployment.",
    ],
    stack: ["Python", "TensorFlow", "ConvLSTM", "OpenCV", "Streamlit", "Scikit-learn"],
    link: { label: "Try the live demo", href: "https://huggingface.co/spaces/Vaibhav0710/Lstm" },
  },
  {
    title: "Electric Vehicle Data Analysis",
    period: "Jul – Aug 2025",
    area: "SQL analytics",
    glyph: "bolt",
    summary: "EV adoption across states, cities and model years, analysed in MySQL.",
    points: [
      "**20** SQL queries on adoption trends by state, city and model year.",
      "CTEs, window functions, joins and indexing to surface the top EV models and price segments.",
    ],
    stack: ["MySQL", "SQL"],
  },
];

export const skillGroups = [
  {
    title: "Voice & real-time AI",
    items: ["Hume EVI", "Speech-to-text", "Text-to-speech", "WebSocket streaming", "Voice activity and interruption handling"],
  },
  {
    title: "LLMs & retrieval",
    items: ["Prompt engineering", "Tool and function calling", "RAG pipelines", "OpenAI embeddings", "Milvus semantic search"],
  },
  {
    title: "Backend & deployment",
    items: ["Python and FastAPI", "REST APIs", "PostgreSQL and Redis", "Docker and MinIO", "Git and GitHub"],
  },
  {
    title: "ML & data",
    items: ["Computer vision and ConvLSTM", "Scikit-learn", "Pandas and NumPy", "SQL and MySQL", "Tableau, Matplotlib, Seaborn"],
  },
];

export const about = [
  "I build AI you can talk to. At Biz4Group that means real-time voice: audio streaming over WebSockets, speech in and speech out, and a memory that finds the right context in a vector database.",
  "I care about the parts that make a conversation feel natural, such as handling interruptions, keeping echo out of the microphone and remembering what was said before.",
  "I started in mechanical engineering and moved into AI through a postgraduate certification in data science and IBM certifications in generative AI, RAG and vector databases. Away from the keyboard: fitness walks, podcasts and music.",
];

export const education = [
  {
    period: "Sep 2024 – Jun 2025",
    title: "Postgraduate Certification, Data Science & Analytics",
    org: "Imarticus Learning",
  },
  {
    period: "Aug 2017 – Sep 2021",
    title: "B.Tech, Mechanical Engineering",
    org: "Swami Keshvanand Institute of Technology, Management & Gramothan",
  },
];

export const certifications = [
  { title: "Generative AI", org: "IBM" },
  { title: "Retrieval-Augmented Generation (RAG)", org: "IBM" },
  { title: "Vector Databases for AI Applications", org: "IBM" },
  { title: "BCG X Data Science Job Simulation", org: "Forage" },
];
