import React, { useState, useRef, useEffect } from 'react';
import { Button, SafeAreaView, StyleSheet, View, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Audio } from 'expo-av';
import InCallManager from 'react-native-incall-manager';
import {
  mediaDevices,
  RTCPeerConnection,
  MediaStream,
  RTCView,
} from 'react-native-webrtc-web-shim';
import { clientTools, clientToolsSchema } from './utils/tools';

import * as Brightness from 'expo-brightness';

const App = () => {
  useEffect(() => {
    (async () => {
      const { status } = await Brightness.requestPermissionsAsync();
      console.log('brightness status', status);
      // if (status === 'granted') {
      //   Brightness.setSystemBrightnessAsync(0);
      // }
    })();
  }, []);

  const [isSessionActive, setIsSessionActive] = useState(false);
  const [events, setEvents] = useState<any[]>([]);
  const [transcript, setTranscript] = useState('');
  const [dataChannel, setDataChannel] = useState<null | ReturnType<
    RTCPeerConnection['createDataChannel']
  >>(null);
  const peerConnection = useRef<null | RTCPeerConnection>(null);
  const [localMediaStream, setLocalMediaStream] = useState<null | MediaStream>(
    null
  );
  const remoteMediaStream = useRef<MediaStream>(new MediaStream());
  const isVoiceOnly = true;

  async function startSession() {
    // Enable audio
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
    // Start InCallManager and force speaker
    InCallManager.start({ media: 'audio' });
    InCallManager.setForceSpeakerphoneOn(true);

    // Create a peer connection
    const pc = new RTCPeerConnection();
    // Set up some event listeners
    pc.addEventListener('connectionstatechange', (e) => {
      console.log('connectionstatechange', e);
    });
    pc.addEventListener('track', (event) => {
      if (event.track) remoteMediaStream.current.addTrack(event.track);
    });

    // Add local audio track for microphone input in the browser
    const ms = await mediaDevices.getUserMedia({
      audio: true,
    });
    if (isVoiceOnly) {
      let videoTrack = await ms.getVideoTracks()[0];
      if (videoTrack) videoTrack.enabled = false;
    }

    setLocalMediaStream(ms);
    pc.addTrack(ms.getTracks()[0]);

    // Set up data channel for sending and receiving events
    const dc = pc.createDataChannel('oai-events');
    setDataChannel(dc);

    // Start the session using the Session Description Protocol (SDP)
    const offer = await pc.createOffer({});
    await pc.setLocalDescription(offer);

    const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL || 'http://localhost:3000';
    const sdpResponse = await fetch(`${backendUrl}/rtc`, {
      method: 'POST',
      body: offer.sdp,
      headers: {
        'Content-Type': 'application/sdp',
      },
    });

    const answer = {
      type: 'answer',
      sdp: await sdpResponse.text(),
    };
    await pc.setRemoteDescription(answer);

    peerConnection.current = pc;
  }

  // Stop current session, clean up peer connection and data channel
  function stopSession() {
    // Stop InCallManager
    InCallManager.stop();
    
    if (dataChannel) {
      dataChannel.close();
    }
    if (peerConnection.current) {
      peerConnection.current.close();
    }

    setIsSessionActive(false);
    setDataChannel(null);
    peerConnection.current = null;
  }

  // Attach event listeners to the data channel when a new one is created
  useEffect(() => {
    function configureTools() {
      console.log('Configuring the client side tools');
      const event = {
        type: 'session.update',
        session: {
          type: 'realtime',
          model: 'gpt-realtime',
          output_modalities: ['audio', 'text'],
          instructions:
            'You are a helpful assistant. You have access to certain tools that allow you to check the user device battery level and change the display brightness. Use these tolls if the user asks about them. Otherwise, just answer the question.',
          // Provide the tools. Note they match the keys in the `clientTools` object above.
          tools: clientToolsSchema,
        },
      };
      dataChannel.send(JSON.stringify(event));
    }

    if (dataChannel) {
      // Append new server events to the list
      // TODO: load types from OpenAI SDK.
      dataChannel.addEventListener('message', async (e: any) => {
        const data = JSON.parse(e.data);
        console.log('dataChannel message', data);
        setEvents((prev) => [data, ...prev]);
        // Transcript updates
        if (data.type === 'response.audio_transcript.done') {
          setTranscript(data.transcript);
        }
        // New API: handle function calls from response.done
        if (data.type === 'response.done' && data.response?.output) {
          try {
            const outputs = data.response.output as any[];
            for (const out of outputs) {
              if (out.type === 'function_call') {
                const functionName: keyof typeof clientTools = out.name;
                const tool: any = clientTools[functionName];
                if (tool !== undefined) {
                  console.log(
                    `Calling local function ${out.name} with ${out.arguments}`
                  );
                  const args = out.arguments ? JSON.parse(out.arguments) : {};
                  const result = await tool(args);
                  console.log('result', result);
                  const event = {
                    type: 'conversation.item.create',
                    item: {
                      type: 'function_call_output',
                      call_id: out.call_id,
                      output: JSON.stringify(result),
                    },
                  };
                  dataChannel.send(JSON.stringify(event));
                  dataChannel.send(JSON.stringify({ type: 'response.create' }));
                }
              }
            }
          } catch (err) {
            console.warn('Failed to process response.done for function call', err);
          }
        }

        // Back-compat: legacy streaming function call args
        if (data.type === 'response.function_call_arguments.done') {
          const functionName: keyof typeof clientTools = data.name;
          const tool: any = clientTools[functionName];
          if (tool !== undefined) {
            console.log(
              `Calling local function ${data.name} with ${data.arguments}`
            );
            const args = JSON.parse(data.arguments);
            const result = await tool(args);
            console.log('result', result);
            const event = {
              type: 'conversation.item.create',
              item: {
                type: 'function_call_output',
                call_id: data.call_id,
                output: JSON.stringify(result),
              },
            };
            dataChannel.send(JSON.stringify(event));
            dataChannel.send(JSON.stringify({ type: 'response.create' }));
          }
        }
      });

      // Set session active when the data channel is opened
      dataChannel.addEventListener('open', () => {
        setIsSessionActive(true);
        setEvents([]);
        // Configure the client side tools
        configureTools();
      });
    }
  }, [dataChannel]);

  return (
    <>
      <StatusBar style="auto" />
      <SafeAreaView style={styles.container}>
        <View>
          {!isSessionActive ? (
            <Button
              title="Start"
              onPress={startSession}
              disabled={isSessionActive}
            />
          ) : (
            <Button
              title="Stop"
              onPress={stopSession}
              disabled={!isSessionActive}
            />
          )}
          <RTCView stream={remoteMediaStream.current} />
        </View>
        <Text style={styles.text}>{transcript}</Text>
      </SafeAreaView>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'stretch',
    justifyContent: 'center',
  },
  text: { textAlign: 'center', fontSize: 88 },
});

export default App;
