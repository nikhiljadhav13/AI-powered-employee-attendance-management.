const getLocation = () => {
    return new Promise((resolve, reject) => {

        // Check whether browser supports GPS
        if (!navigator.geolocation) {
            reject(new Error('Geolocation is not supported by your browser'));
            return;
        }

        // Request current location
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const location = {
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude,
                    accuracy: position.coords.accuracy
                };

                resolve(location);
            },

            (error) => {
                reject(new Error(error.message));
            },

            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 0
            }
        );
    });
};

export default getLocation;
