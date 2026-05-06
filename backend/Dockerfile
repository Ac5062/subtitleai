FROM node:20-alpine

# Install FFmpeg
RUN apk add --no-cache ffmpeg

WORKDIR /app

COPY package.json ./
RUN npm install --production

COPY . .

# Create working dirs
RUN mkdir -p uploads audio outputs

EXPOSE 3001

CMD ["node", "server.js"]
