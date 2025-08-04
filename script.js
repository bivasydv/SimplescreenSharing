document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const homeView = document.getElementById('home-view');
    const sharingView = document.getElementById('sharing-view');
    const startShareBtn = document.getElementById('start-share-btn');
    const stopShareBtn = document.getElementById('stop-share-btn');
    const toggleMicBtn = document.getElementById('toggle-mic-btn');
    const toggleCamBtn = document.getElementById('toggle-cam-btn');
    const toggleScreenAudioBtn = document.getElementById('toggle-screen-audio-btn');
    const localVideo = document.getElementById('local-video');
    const shareLinkInput = document.getElementById('share-link');
    const copyLinkBtn = document.getElementById('copy-link-btn');

    // Status Indicators
    const connectionStatus = document.getElementById('connection-status');
    const micStatus = document.getElementById('mic-status');
    const camStatus = document.getElementById('cam-status');
    const screenStatus = document.getElementById('screen-status');

    // WebRTC and state variables
    let peer;
    let localStream;
    let screenStream;
    let micEnabled = true;
    let camEnabled = false;
    let screenAudioEnabled = false;
    let currentCall;

    // Initialize PeerJS
    function initializePeer(peerId) {
        peer = new Peer(peerId);

        peer.on('open', (id) => {
            const joinURL = `${window.location.origin}/join.html?peerId=${id}`;
            shareLinkInput.value = joinURL;
            console.log('PeerJS initialized. Peer ID:', id);
        });

        peer.on('connection', (conn) => {
            connectionStatus.textContent = `Connected to peer: ${conn.peer}`;
            conn.on('close', () => {
                connectionStatus.textContent = 'Peer disconnected. Waiting for connection...';
            });
        });

        peer.on('call', (call) => {
            // This is unexpected for the host, but we can handle it
            console.log('Incoming call from', call.peer);
            call.close();
        });
        
        peer.on('error', (err) => {
            console.error('PeerJS error:', err);
            alert(`An error occurred with PeerJS: ${err.message}`);
            if (err.type === 'peer-unavailable') {
                connectionStatus.textContent = 'Could not connect to peer. Please check the ID.';
            }
        });
    }

    // Start the sharing session
    async function startSharing() {
        try {
            // Generate a random ID for the host
            const peerId = `host-${Math.random().toString(36).substr(2, 9)}`;
            initializePeer(peerId);

            // Get screen sharing stream
            screenStream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: screenAudioEnabled
            });

            // Get user media (mic/cam)
            const userMediaStream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: false // Camera starts off
            });

            // Combine streams
            localStream = new MediaStream([...screenStream.getVideoTracks(), ...userMediaStream.getAudioTracks()]);
            
            // Show local video preview (screen only)
            const videoPreviewStream = new MediaStream(screenStream.getVideoTracks());
            localVideo.srcObject = videoPreviewStream;
            
            // Mute the mic initially if needed
            localStream.getAudioTracks().forEach(track => track.enabled = micEnabled);

            // UI updates
            homeView.classList.add('hidden');
            sharingView.classList.remove('hidden');
            updateStatusText();

            // Listen for viewer connections
            peer.on('connection', (conn) => {
                conn.on('open', () => {
                    console.log(`Data connection opened with ${conn.peer}`);
                    if (localStream) {
                       currentCall = peer.call(conn.peer, localStream);
                       if(currentCall){
                            currentCall.on('close', () => {
                                console.log('Call closed.');
                                currentCall = null;
                            });
                       }
                    }
                });
            });

            // Handle when user stops sharing via browser UI
            screenStream.getVideoTracks()[0].onended = () => {
                stopSharing();
            };

        } catch (err) {
            console.error('Error starting share:', err);
            alert('Could not start screen sharing. Please grant permissions and try again.');
        }
    }

    // Stop the sharing session
    function stopSharing() {
        if (localStream) {
            localStream.getTracks().forEach(track => track.stop());
        }
        if (screenStream) {
            screenStream.getTracks().forEach(track => track.stop());
        }
        if (currentCall) {
            currentCall.close();
        }
        if (peer) {
            peer.destroy();
        }
        
        localStream = null;
        screenStream = null;
        currentCall = null;
        
        homeView.classList.remove('hidden');
        sharingView.classList.add('hidden');
        localVideo.srcObject = null;
        connectionStatus.textContent = 'Waiting for connection...';
    }

    // Toggle microphone
    function toggleMic() {
        micEnabled = !micEnabled;
        if (localStream) {
            localStream.getAudioTracks().forEach(track => {
                // Only toggle the microphone track, not screen audio
                if (track.label.toLowerCase().includes('audio')) {
                     track.enabled = micEnabled;
                }
            });
        }
        toggleMicBtn.classList.toggle('bg-green-600', micEnabled);
        toggleMicBtn.classList.toggle('bg-red-600', !micEnabled);
        updateStatusText();
    }

    // Toggle camera
    async function toggleCamera() {
        camEnabled = !camEnabled;
        try {
            const videoTracks = localStream.getVideoTracks();
            // Remove existing camera track if any
            videoTracks.forEach(track => {
                if (track.label.toLowerCase().includes('camera')) {
                    track.stop();
                    localStream.removeTrack(track);
                }
            });

            if (camEnabled) {
                const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
                const camTrack = camStream.getVideoTracks()[0];
                localStream.addTrack(camTrack);
            }
            
            // We need to replace the stream in the existing call
            if (currentCall) {
                const sender = currentCall.peerConnection.getSenders().find(s => s.track.kind === 'video');
                // The main video track is the screen share, we might need a more complex logic
                // for multi-video stream. For simplicity, this example focuses on one video track.
                // A more robust solution would use multiple transceivers.
                console.log("Camera toggling requires more advanced stream management.");
            }

        } catch (err) {
            console.error('Error toggling camera:', err);
            camEnabled = false; // Revert state on error
        }
        
        toggleCamBtn.classList.toggle('bg-green-600', camEnabled);
        toggleCamBtn.classList.toggle('bg-red-600', !camEnabled);
        updateStatusText();
    }
    
    // Toggle Screen Audio
    async function toggleScreenAudio() {
        screenAudioEnabled = !screenAudioEnabled;
        alert('To apply screen audio changes, you need to restart the screen share.');
        stopSharing();
        // Ideally, you'd restart sharing automatically, but giving user control is safer.
        updateStatusText();
    }


    // Update status text indicators
    function updateStatusText() {
        micStatus.textContent = `Mic is ${micEnabled ? 'ON' : 'OFF'}`;
        camStatus.textContent = `Camera is ${camEnabled ? 'ON' : 'OFF'}`;
        screenStatus.textContent = `Screen Sharing is ${screenStream ? 'ACTIVE' : 'INACTIVE'}`;
    }

    // Copy share link to clipboard
    function copyLink() {
        shareLinkInput.select();
        document.execCommand('copy');
        copyLinkBtn.textContent = 'Copied!';
        setTimeout(() => {
            copyLinkBtn.textContent = 'Copy';
        }, 2000);
    }

    // Event Listeners
    startShareBtn.addEventListener('click', startSharing);
    stopShareBtn.addEventListener('click', stopSharing);
    toggleMicBtn.addEventListener('click', toggleMic);
    toggleCamBtn.addEventListener('click', toggleCamera);
    toggleScreenAudioBtn.addEventListener('click', toggleScreenAudio);
    copyLinkBtn.addEventListener('click', copyLink);
});
